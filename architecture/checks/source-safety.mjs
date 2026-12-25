import { parseSync } from "oxc-parser";
import { posix } from "node:path";

const FORBIDDEN_RUNTIME_IDENTIFIERS = new Map([
  ["eval", "eval-based module loading"],
  ["Function", "Function-constructor module loading"],
  ["Reflect", "reflective runtime access"],
  ["createRequire", "createRequire-based module loading"],
  ["getBuiltinModule", "process.getBuiltinModule"],
  ["globalThis", "ambient globalThis runtime access"],
  ["process", "ambient process runtime access"],
  ["require", "CommonJS require"],
]);

const SOURCE_DIRECTIVES = Object.freeze([
  [/@jsxImportSource\b/u, "JSX import-source directives"],
  [/^\s*\/\/\/\s*<reference\b/mu, "triple-slash dependency directives"],
]);

const REFLECTIVE_RUNTIME_PROPERTIES = new Map([
  ["constructor", "reflective Function-constructor access"],
  ["getOwnPropertyDescriptor", "reflective property-descriptor access"],
  ["getOwnPropertyDescriptors", "reflective property-descriptor access"],
  ["getOwnPropertyNames", "reflective property-name access"],
  ["getOwnPropertySymbols", "reflective property-symbol access"],
  ["getPrototypeOf", "reflective prototype access"],
  ["setPrototypeOf", "reflective prototype access"],
  ["prototype", "reflective prototype access"],
  ["__proto__", "reflective prototype access"],
  ["__defineGetter__", "reflective accessor access"],
  ["__defineSetter__", "reflective accessor access"],
  ["__lookupGetter__", "reflective accessor access"],
  ["__lookupSetter__", "reflective accessor access"],
]);

const COMPUTED_RUNTIME_PROPERTY_ACCESS = "computed runtime property access";
const DYNAMIC_MODULE_LOADING = "dynamic module loading";
const ASSERTION_NAMESPACE_ESCAPE = "assertion namespace escape or mutation";
const ASSERTION_NAMESPACE_REEXPORT = "assertion namespace re-export";
const ASSERTION_MODULES = new Set(["node:assert", "node:assert/strict"]);
const INERT_INSPECTION_ARITY = new Map([
  ["Object.getOwnPropertyDescriptor", 2],
  ["Object.getOwnPropertyDescriptors", 1],
  ["Object.getOwnPropertySymbols", 1],
  ["Object.getPrototypeOf", 1],
  ["Reflect.ownKeys", 1],
]);

function hasRuntimeFunctionBody(body) {
  return (
    body?.type === "BlockStatement" &&
    body.body?.some(
      (statement) =>
        statement.type !== "EmptyStatement" &&
        !(
          statement.type === "ExpressionStatement" &&
          statement.expression?.type === "Literal" &&
          typeof statement.expression.value === "string"
        ),
    ) === true
  );
}

function walk(value, visit, seen = new Set(), parent) {
  if (typeof value !== "object" || value === null || seen.has(value)) {
    return;
  }
  seen.add(value);
  if (visit(value, parent) === false) {
    return;
  }
  for (const child of Object.values(value)) {
    if (Array.isArray(child)) {
      for (const entry of child) {
        walk(entry, visit, seen, value);
      }
    } else {
      walk(child, visit, seen, value);
    }
  }
}

function directInspectionTarget(node) {
  return ["Identifier", "ObjectExpression", "ArrayExpression"].includes(node?.type) ||
    (node?.type === "ConditionalExpression" &&
      directInspectionTarget(node.consequent) && directInspectionTarget(node.alternate));
}

function inspectionResultPosition(node, parents) {
  let parent = parents.get(node);
  while (
    (parent?.type === "MemberExpression" && parent.object === node) ||
    (["ChainExpression", "ParenthesizedExpression", "TSAsExpression", "TSNonNullExpression",
      "TSSatisfiesExpression", "TSTypeAssertion"].includes(parent?.type) && parent.expression === node)
  ) {
    node = parent;
    parent = parents.get(node);
  }
  return { node, parent };
}

function invokedInspectionResult({ node, parent }) {
  return (["CallExpression", "NewExpression"].includes(parent?.type) && parent.callee === node) ||
    (parent?.type === "TaggedTemplateExpression" && parent.tag === node);
}

function assignedInspectionResult({ node, parent }) {
  if (parent?.type === "VariableDeclarator" && parent.init === node) return parent.id;
  if (parent?.type === "AssignmentExpression" && parent.right === node) return parent.left;
  return undefined;
}

// Descriptor inspection is necessary to reject accessors without executing
// them. The allowance uses direct data targets and named, unmodified intrinsics.
// Known result calls and local alias escapes remain forbidden; this bounded
// structural check does not claim interprocedural taint or hostile-code containment.
// Reuse the existing parsed tree and walker instead of introducing a classifier.
function inertInspectionNodes(program, filename) {
  const candidates = [];
  const parents = new Map();
  const unavailableGlobals = new Set();
  walk(program, (node, parent) => {
    if (parent !== undefined) parents.set(node, parent);
    if (node.type === "Identifier" && ["Object", "Reflect"].includes(node.name)) {
      if (parent?.type !== "MemberExpression" || parent.object !== node) {
        unavailableGlobals.add(node.name);
      }
    }
    if (
      node.type === "AssignmentExpression" ||
      node.type === "UpdateExpression" ||
      (node.type === "UnaryExpression" && node.operator === "delete")
    ) {
      const target = node.left ?? node.argument;
      if (target?.type === "MemberExpression" && target.object?.type === "Identifier") {
        unavailableGlobals.add(target.object.name);
      }
    }
    const member = node.type === "CallExpression" ? node.callee : undefined;
    if (
      member?.type !== "MemberExpression" ||
      member.computed || member.optional || node.optional ||
      member.object?.type !== "Identifier" || member.property?.type !== "Identifier"
    ) {
      return;
    }
    const arity = INERT_INSPECTION_ARITY.get(`${member.object.name}.${member.property.name}`);
    if (
      arity !== undefined && node.arguments.length === arity &&
      node.arguments.every((argument) => argument.type !== "SpreadElement") &&
      directInspectionTarget(node.arguments[0])
    ) {
      candidates.push({ member, call: node });
    }
  });
  // Only the established inert copier's immutable local result supports a
  // numeric literal read. The import cannot be shadowed, aliased or reassigned.
  // Its existing snapshotMetadata contract requires trusted decoded data and
  // excludes candidate-created Proxy objects. This static recognition proves
  // neither runtime input provenance nor hostile-code containment.
  // The source graph supplies a repository-relative path. Resolve the edge,
  // rather than granting meaning to a helper basename in an unrelated feature.
  const importsCanonicalHelper = (statement, helper) => {
    if (statement.type !== "ImportDeclaration" || statement.importKind === "type" ||
        typeof statement.source?.value !== "string" || !statement.source.value.startsWith(".")) return false;
    const target = posix.normalize(posix.join(posix.dirname(filename.replaceAll("\\", "/")), statement.source.value));
    const typed = target.endsWith(".js") ? target.slice(0, -3) + ".ts" : target;
    return typed === `packages/core/src/features/contributions/${helper}.ts`;
  };
  const snapshotImports = new Set();
  for (const statement of program.body) {
    if (!importsCanonicalHelper(statement, "inert-metadata")) continue;
    for (const specifier of statement.specifiers ?? []) {
      if (specifier.type === "ImportSpecifier" && specifier.imported?.name === "snapshotMetadata" && specifier.importKind !== "type") {
        snapshotImports.add(specifier.local.name);
      }
    }
  }
  const unavailableSnapshots = new Set();
  const snapshotDeclarations = new Map();
  const shadowedSnapshotLocals = new Set();
  walk(program, (node, parent) => {
    if (node.type === "Identifier" && snapshotImports.has(node.name) &&
        !(parent?.type === "ImportSpecifier" || parent?.type === "CallExpression" && parent.callee === node)) {
      unavailableSnapshots.add(node.name);
    }
    if (["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"].includes(node.type)) {
      for (const parameter of node.params ?? []) addPatternBindings(parameter, shadowedSnapshotLocals);
    }
    if (node.type === "CatchClause") addPatternBindings(node.param, shadowedSnapshotLocals);
    if (node.type === "VariableDeclarator" && node.id?.type !== "Identifier") addPatternBindings(node.id, shadowedSnapshotLocals);
    if (node.type === "VariableDeclarator" && node.id?.type === "Identifier") {
      const declarations = snapshotDeclarations.get(node.id.name) ?? [];
      declarations.push(node);
      snapshotDeclarations.set(node.id.name, declarations);
    }
  });
  const snapshots = new Set();
  for (const [name, declarations] of snapshotDeclarations) {
    const node = declarations[0];
    if (declarations.length === 1 && !shadowedSnapshotLocals.has(name) && parents.get(node)?.kind === "const" && node.init?.type === "CallExpression" &&
        node.init.callee?.type === "Identifier" && snapshotImports.has(node.init.callee.name) &&
        !unavailableSnapshots.has(node.init.callee.name)) snapshots.add(name);
  }
  walk(program, (node, parent) => {
    if (node.type !== "MemberExpression" || !node.computed || node.object?.type !== "Identifier" || !snapshots.has(node.object.name) ||
        node.property?.type !== "Literal" || !Number.isSafeInteger(node.property.value) || node.property.value < 0) return;
    // Mutations are not inert reads, even when the actual copier freezes data.
    if ((parent?.type === "AssignmentExpression" && parent.left === node) || parent?.type === "UpdateExpression" ||
        parent?.type === "UnaryExpression" && parent.operator === "delete") return;
    candidates.push({ member: node, call: node });
  });
  const unsafeResults = new Set();
  const resultBindings = new Map();
  for (const { member, call } of candidates) {
    // Key enumeration returns only strings/symbols; its ordinary array methods
    // are used by the metadata guard. Descriptors/prototypes can expose functions.
    if (["ownKeys", "getOwnPropertySymbols"].includes(member.property.name)) continue;
    const position = inspectionResultPosition(call, parents);
    if (invokedInspectionResult(position)) unsafeResults.add(member);
    const binding = assignedInspectionResult(position);
    if (binding !== undefined) {
      if (binding.type !== "Identifier") unsafeResults.add(member);
      else {
        const members = resultBindings.get(binding.name) ?? new Set();
        members.add(member);
        resultBindings.set(binding.name, members);
      }
    }
  }
  // Follow local value aliases conservatively, including TypeScript wrappers.
  // Only explicit unknown-data locals may retain an inspected value. Other
  // alias creation still refuses, and derived values cannot become code.
  const retainedDataAliases = new Set();
  let aliasesChanged = true;
  while (aliasesChanged) {
    aliasesChanged = false;
    walk(program, (node) => {
      if (node.type !== "Identifier" || !resultBindings.has(node.name)) return;
      const position = inspectionResultPosition(node, parents);
      const binding = assignedInspectionResult(position);
      if (binding === undefined) return;
      if (binding.type !== "Identifier" || binding.typeAnnotation?.typeAnnotation?.type !== "TSUnknownKeyword") {
        for (const member of resultBindings.get(node.name)) unsafeResults.add(member);
        return;
      }
      retainedDataAliases.add(binding.name);
      const members = resultBindings.get(binding.name) ?? new Set();
      for (const member of resultBindings.get(node.name)) {
        if (!members.has(member)) { members.add(member); aliasesChanged = true; }
      }
      resultBindings.set(binding.name, members);
    });
  }
  const dataPredicates = new Set();
  for (const statement of program.body) {
    if (!importsCanonicalHelper(statement, "identity")) continue;
    for (const specifier of statement.specifiers ?? []) {
      if (specifier.type === "ImportSpecifier" && specifier.importKind !== "type" && ["validId", "validRevision"].includes(specifier.imported?.name)) {
        dataPredicates.add(specifier.local.name);
      }
    }
  }
  walk(program, (node, parent) => {
    if (node.type === "Identifier" && dataPredicates.has(node.name) &&
        !(parent?.type === "ImportSpecifier" || parent?.type === "CallExpression" && parent.callee === node)) dataPredicates.delete(node.name);
  });
  const retainedValueEscapes = (position) => {
    let { node, parent } = position;
    let aggregate = false;
    let wrapped = false;
    while (parent) {
      // Spreading retained input performs iteration/property reads before the
      // copier runs, so even the inert sink cannot make that operation safe.
      if (parent.type === "SpreadElement") return true;
      if (parent.type === "Property" && parent.value === node && parents.get(parent)?.type === "ObjectExpression") {
        node = parents.get(parent); aggregate = true;
      } else if (["ArrayExpression", "ObjectExpression", "LogicalExpression", "SequenceExpression"].includes(parent.type) ||
          parent.type === "ConditionalExpression" && (parent.consequent === node || parent.alternate === node) ||
          ["TSAsExpression", "TSSatisfiesExpression", "TSNonNullExpression", "TSTypeAssertion", "ParenthesizedExpression"].includes(parent.type)) {
        aggregate ||= ["ArrayExpression", "ObjectExpression"].includes(parent.type);
        node = parent;
      } else break;
      wrapped = true;
      parent = parents.get(node);
    }
    // Freeze preserves callable values; only the established copier is an inert aggregate sink.
    if (aggregate) return !(parent?.type === "CallExpression" && !parent.optional && parent.arguments.length === 1 &&
      parent.arguments[0] === node && parent.callee?.type === "Identifier" && snapshotImports.has(parent.callee.name) &&
      !unavailableSnapshots.has(parent.callee.name));
    return ["ReturnStatement", "ThrowStatement", "YieldExpression", "AwaitExpression", "TemplateLiteral", "ExportSpecifier", "ExportDefaultDeclaration"].includes(parent?.type) ||
      parent?.type === "NewExpression" && parent.arguments.includes(node) ||
      parent?.type === "AssignmentPattern" && parent.right === node ||
      parent?.type === "ForOfStatement" && parent.right === node ||
      parent?.type === "ArrowFunctionExpression" && parent.body === node ||
      parent?.type === "VariableDeclarator" && parent.id === node &&
        parents.get(parents.get(parent))?.type === "ExportNamedDeclaration" ||
      wrapped && (assignedInspectionResult({ node, parent }) !== undefined || invokedInspectionResult({ node, parent }) ||
        parent?.type === "CallExpression" && parent.arguments.includes(node));
  };
  walk(program, (node) => {
    if (node.type !== "Identifier" || !resultBindings.has(node.name)) return;
    const position = inspectionResultPosition(node, parents);
    const callbackEscape = retainedDataAliases.has(node.name) && position.parent?.type === "CallExpression" && position.parent.arguments.includes(position.node) &&
      !(position.parent.callee?.type === "Identifier" && dataPredicates.has(position.parent.callee.name));
    const inspectionEscape = retainedDataAliases.has(node.name) &&
      [...resultBindings.get(node.name)].some(member => !member.computed) && retainedValueEscapes(position);
    if (invokedInspectionResult(position) || callbackEscape || inspectionEscape) {
      for (const member of resultBindings.get(node.name)) unsafeResults.add(member);
    }
  });
  const permitted = new Set();
  for (const { member } of candidates) {
    if (!unavailableGlobals.has(member.object.name) && !unsafeResults.has(member)) {
      permitted.add(member);
      permitted.add(member.object);
    }
  }
  walk(program, (node, parent) => {
    // Comparing the captured prototype to the unmodified intrinsic is inert;
    // exposing or dispatching through Object.prototype stays forbidden.
    if (node.type !== "MemberExpression" || node.computed || node.object?.name !== "Object" ||
        node.property?.name !== "prototype" || unavailableGlobals.has("Object") ||
        parent?.type !== "BinaryExpression" || !["===", "!=="].includes(parent.operator)) return;
    const other = parent.left === node ? parent.right : parent.left;
    const origins = other?.type === "Identifier" ? resultBindings.get(other.name) : undefined;
    if (origins?.size > 0 && [...origins].every(member => member.property.name === "getPrototypeOf" && permitted.has(member))) {
      permitted.add(node);
    }
  });
  return permitted;
}

function runtimeInitializer(node) {
  if (node === null || node === undefined) {
    return false;
  }
  if (
    [
      "ParenthesizedExpression",
      "TSAsExpression",
      "TSNonNullExpression",
      "TSSatisfiesExpression",
      "TSTypeAssertion",
    ].includes(node.type)
  ) {
    return runtimeInitializer(node.expression);
  }
  if (!["ArrowFunctionExpression", "FunctionExpression"].includes(node.type)) {
    return true;
  }
  return node.body?.type !== "BlockStatement" || hasRuntimeFunctionBody(node.body);
}

function runtimeDeclaration(node) {
  if (typeof node !== "object" || node === null) {
    return false;
  }
  if (node.type === "ExportNamedDeclaration" || node.type === "ExportDefaultDeclaration") {
    return runtimeDeclaration(node.declaration);
  }
  if (node.declare === true) {
    return false;
  }
  if (node.type === "VariableDeclaration") {
    return node.declarations?.some((declaration) => runtimeInitializer(declaration.init)) === true;
  }
  if (["ArrowFunctionExpression", "FunctionExpression"].includes(node.type)) {
    return runtimeInitializer(node);
  }
  if (node.type === "ClassExpression") {
    return node.body?.body?.length > 0;
  }
  if (node.type === "ClassDeclaration") {
    return node.body?.body?.length > 0;
  }
  if (node.type === "FunctionDeclaration") {
    return hasRuntimeFunctionBody(node.body);
  }
  return node.type === "TSEnumDeclaration" && node.body?.members?.length > 0;
}

function runtimeBindingNames(node) {
  if (typeof node !== "object" || node === null || node.declare === true) {
    return [];
  }
  if (node.type === "VariableDeclaration") {
    return (
      node.declarations
        ?.filter(
          (declaration) =>
            runtimeInitializer(declaration.init) && declaration.id?.type === "Identifier",
        )
        .map((declaration) => declaration.id.name) ?? []
    );
  }
  if (
    ["ClassDeclaration", "FunctionDeclaration"].includes(node.type) &&
    runtimeDeclaration(node) &&
    node.id?.name !== undefined
  ) {
    return [node.id.name];
  }
  if (
    node.type === "TSEnumDeclaration" &&
    runtimeDeclaration(node) &&
    node.id?.name !== undefined
  ) {
    return [node.id.name];
  }
  return [];
}

function runtimeValueBindingNames(node) {
  if (typeof node !== "object" || node === null || node.declare === true) {
    return [];
  }
  if (node.type === "VariableDeclaration") {
    return (
      node.declarations
        ?.filter((declaration) => declaration.init != null && declaration.id?.type === "Identifier")
        .map((declaration) => declaration.id.name) ?? []
    );
  }
  if (
    ["ClassDeclaration", "FunctionDeclaration", "TSEnumDeclaration"].includes(node.type) &&
    node.id?.name !== undefined
  ) {
    return [node.id.name];
  }
  return [];
}

function syntaxName(node) {
  if (typeof node?.name === "string") {
    return node.name;
  }
  if (typeof node?.value === "string") {
    return node.value;
  }
  return undefined;
}

function exportedRuntimeImplementationNames(program) {
  const runtimeBindings = new Set();
  const exportedBindings = new Set();
  for (const node of program.body) {
    const declaration = ["ExportNamedDeclaration", "ExportDefaultDeclaration"].includes(node.type)
      ? node.declaration
      : node;
    for (const binding of runtimeBindingNames(declaration)) {
      runtimeBindings.add(binding);
    }
  }
  for (const node of program.body) {
    if (node.type === "ExportDefaultDeclaration" && runtimeDeclaration(node.declaration)) {
      exportedBindings.add("default");
    }
    if (
      node.type === "ExportDefaultDeclaration" &&
      node.declaration?.type === "Identifier" &&
      runtimeBindings.has(node.declaration.name)
    ) {
      exportedBindings.add("default");
    }
    if (node.type === "ExportNamedDeclaration") {
      for (const binding of runtimeBindingNames(node.declaration)) {
        exportedBindings.add(binding);
      }
      if (node.source === null && node.exportKind !== "type") {
        for (const specifier of node.specifiers ?? []) {
          const localName = syntaxName(specifier.local);
          const exportedName = syntaxName(specifier.exported);
          if (
            specifier.exportKind !== "type" &&
            localName !== undefined &&
            exportedName !== undefined &&
            runtimeBindings.has(localName)
          ) {
            exportedBindings.add(exportedName);
          }
        }
      }
    }
  }
  return [...exportedBindings];
}

function localRuntimeExportBindings(program) {
  const importedBindings = new Set();
  for (const node of program.body) {
    if (node.type !== "ImportDeclaration" || node.importKind === "type") {
      continue;
    }
    for (const specifier of node.specifiers ?? []) {
      if (specifier.importKind !== "type" && specifier.local?.name !== undefined) {
        importedBindings.add(specifier.local.name);
      }
    }
  }

  const exportedBindings = [];
  const addExport = (exportedName, localName) => {
    exportedBindings.push({ exportedName, localName });
  };
  for (const node of program.body) {
    if (node.type === "ExportDefaultDeclaration") {
      const importedIdentifier =
        node.declaration?.type === "Identifier" && importedBindings.has(node.declaration.name);
      if (!importedIdentifier) {
        const localName = ["ClassDeclaration", "FunctionDeclaration"].includes(
          node.declaration?.type,
        )
          ? (node.declaration.id?.name ?? "#default")
          : "#default";
        addExport("default", localName);
      }
      continue;
    }
    if (node.type !== "ExportNamedDeclaration" || node.exportKind === "type") {
      continue;
    }
    for (const name of runtimeValueBindingNames(node.declaration)) {
      addExport(name, name);
    }
    if (node.source !== null) {
      continue;
    }
    for (const specifier of node.specifiers ?? []) {
      const localName = syntaxName(specifier.local);
      const exportedName = syntaxName(specifier.exported);
      if (
        specifier.exportKind !== "type" &&
        localName !== undefined &&
        exportedName !== undefined &&
        !importedBindings.has(localName)
      ) {
        addExport(exportedName, localName);
      }
    }
  }
  return exportedBindings;
}

function testBindings(program) {
  const bindings = new Set();
  for (const node of program.body) {
    if (
      node.type !== "ImportDeclaration" ||
      node.importKind === "type" ||
      node.source?.value !== "node:test"
    ) {
      continue;
    }
    for (const specifier of node.specifiers) {
      if (specifier.type === "ImportDefaultSpecifier" && specifier.local?.name !== undefined) {
        bindings.add(specifier.local.name);
      }
      if (
        specifier.type === "ImportSpecifier" &&
        specifier.importKind !== "type" &&
        ["it", "test"].includes(specifier.imported?.name) &&
        specifier.local?.name !== undefined
      ) {
        bindings.add(specifier.local.name);
      }
    }
  }
  return bindings;
}

function assertionBindings(program) {
  const functions = new Map();
  const namespaces = new Set();
  for (const node of program.body) {
    if (
      node.type !== "ImportDeclaration" ||
      node.importKind === "type" ||
      !ASSERTION_MODULES.has(node.source?.value)
    ) {
      continue;
    }
    for (const specifier of node.specifiers) {
      if (
        ["ImportDefaultSpecifier", "ImportNamespaceSpecifier"].includes(specifier.type) &&
        specifier.local?.name !== undefined
      ) {
        namespaces.add(specifier.local.name);
      }
      if (specifier.type === "ImportDefaultSpecifier" && specifier.local?.name !== undefined) {
        functions.set(specifier.local.name, "ok");
      }
      if (
        specifier.type === "ImportSpecifier" &&
        specifier.importKind !== "type" &&
        specifier.imported?.name !== undefined &&
        specifier.local?.name !== undefined
      ) {
        const method = specifier.imported.name === "default" ? "ok" : specifier.imported.name;
        functions.set(specifier.local.name, method);
        if (["default", "strict"].includes(specifier.imported.name)) {
          namespaces.add(specifier.local.name);
        }
      }
    }
  }
  return { functions, namespaces };
}

function importedRuntimeBindings(program) {
  const bindings = new Map();
  for (const node of program.body) {
    if (
      node.type !== "ImportDeclaration" ||
      node.importKind === "type" ||
      typeof node.source?.value !== "string" ||
      ["node:assert", "node:assert/strict", "node:test"].includes(node.source.value)
    ) {
      continue;
    }
    for (const specifier of node.specifiers) {
      if (specifier.importKind !== "type" && specifier.local?.name !== undefined) {
        bindings.set(specifier.local.name, node.source.value);
      }
    }
  }
  return bindings;
}

function assertionMethod(node, assertions) {
  if (node.type !== "CallExpression") {
    return undefined;
  }
  if (node.callee?.type === "Identifier") {
    return assertions.functions.get(node.callee.name);
  }
  if (
    node.callee?.type === "MemberExpression" &&
    node.callee.computed === false &&
    node.callee.object?.type === "Identifier" &&
    assertions.namespaces.has(node.callee.object.name)
  ) {
    return syntaxName(node.callee.property);
  }
  return undefined;
}

const ASSERTION_VALUE_ARGUMENTS = new Map([
  ["ok", [0]],
  ["strict", [0]],
  ["equal", [0, 1]],
  ["notEqual", [0, 1]],
  ["strictEqual", [0, 1]],
  ["notStrictEqual", [0, 1]],
  ["deepEqual", [0, 1]],
  ["notDeepEqual", [0, 1]],
  ["deepStrictEqual", [0, 1]],
  ["notDeepStrictEqual", [0, 1]],
  ["partialDeepStrictEqual", [0, 1]],
  ["match", [0, 1]],
  ["doesNotMatch", [0, 1]],
  ["ifError", [0]],
]);

function activeTestCallback(call) {
  const callbackIndex =
    call.arguments?.findIndex(
      (argument) =>
        argument?.type === "ArrowFunctionExpression" || argument?.type === "FunctionExpression",
    ) ?? -1;
  if (callbackIndex < 0) {
    return undefined;
  }
  for (const [index, argument] of call.arguments.entries()) {
    if (index === callbackIndex) {
      continue;
    }
    if (argument?.type === "Literal" && typeof argument.value === "string") {
      continue;
    }
    if (argument?.type === "TemplateLiteral" && argument.expressions?.length === 0) {
      continue;
    }
    if (argument?.type !== "ObjectExpression") {
      return undefined;
    }
    for (const property of argument.properties ?? []) {
      if (property.type !== "Property" || property.computed === true) {
        return undefined;
      }
      const name = property.key?.name ?? property.key?.value;
      if (!["skip", "todo"].includes(name)) {
        continue;
      }
      if (property.value?.type !== "Literal" || property.value.value !== false) {
        return undefined;
      }
    }
  }
  const callback = call.arguments[callbackIndex];
  return callback.generator === true ? undefined : callback;
}

function registeredTestCallbacks(program, importedTestBindings) {
  const callbacks = [];
  for (const node of program.body) {
    if (
      node.type !== "ExpressionStatement" ||
      node.expression?.type !== "CallExpression" ||
      node.expression.callee?.type !== "Identifier" ||
      !importedTestBindings.has(node.expression.callee.name)
    ) {
      continue;
    }
    const callback = activeTestCallback(node.expression);
    if (callback !== undefined) {
      callbacks.push(callback);
    }
  }
  return callbacks;
}

function addPatternBindings(pattern, bindings) {
  if (pattern?.type === "Identifier") {
    bindings.add(pattern.name);
    return;
  }
  if (["AssignmentPattern", "RestElement", "TSParameterProperty"].includes(pattern?.type)) {
    addPatternBindings(pattern.left ?? pattern.argument ?? pattern.parameter, bindings);
    return;
  }
  if (pattern?.type === "ArrayPattern") {
    for (const element of pattern.elements ?? []) {
      addPatternBindings(element, bindings);
    }
    return;
  }
  if (pattern?.type === "ObjectPattern") {
    for (const property of pattern.properties ?? []) {
      addPatternBindings(
        property.type === "Property" ? property.value : property.argument,
        bindings,
      );
    }
  }
}

function callbackLocalBindings(callback) {
  const bindings = new Set();
  if (callback.type === "FunctionExpression" && callback.id?.name !== undefined) {
    bindings.add(callback.id.name);
  }
  for (const parameter of callback.params ?? []) {
    addPatternBindings(parameter, bindings);
  }
  walk(callback.body, (node) => {
    if (node.type === "VariableDeclarator") {
      addPatternBindings(node.id, bindings);
    }
    if (["ClassDeclaration", "FunctionDeclaration"].includes(node.type)) {
      if (node.id?.name !== undefined) {
        bindings.add(node.id.name);
      }
      return false;
    }
    if (["ArrowFunctionExpression", "ClassExpression", "FunctionExpression"].includes(node.type)) {
      return false;
    }
    if (node.type === "CatchClause") {
      addPatternBindings(node.param, bindings);
    }
    return undefined;
  });
  return bindings;
}

function directAssertionCalls(callback, assertions) {
  if (callback.body?.type !== "BlockStatement") {
    const method = assertionMethod(callback.body, assertions);
    return method === undefined ? [] : [{ call: callback.body, method }];
  }
  const statements = callback.body.body.filter((statement) => statement.type !== "EmptyStatement");
  if (statements.length === 0) {
    return [];
  }
  const calls = [];
  for (const statement of statements) {
    if (statement.type !== "ExpressionStatement") {
      return [];
    }
    const method = assertionMethod(statement.expression, assertions);
    if (method === undefined) {
      return [];
    }
    calls.push({ call: statement.expression, method });
  }
  return calls;
}

function unsafeAssertionNamespaces(program, testCallbacks, assertions) {
  const allowedReferences = new Set();
  for (const callback of testCallbacks) {
    const locals = callbackLocalBindings(callback);
    const visibleAssertions = {
      functions: new Map([...assertions.functions].filter(([name]) => !locals.has(name))),
      namespaces: new Set([...assertions.namespaces].filter((name) => !locals.has(name))),
    };
    for (const { call } of directAssertionCalls(callback, visibleAssertions)) {
      if (
        call.callee?.type === "Identifier" &&
        visibleAssertions.namespaces.has(call.callee.name)
      ) {
        allowedReferences.add(call.callee);
      }
      if (
        call.callee?.type === "MemberExpression" &&
        call.callee.computed === false &&
        call.callee.object?.type === "Identifier" &&
        visibleAssertions.namespaces.has(call.callee.object.name)
      ) {
        allowedReferences.add(call.callee.object);
      }
    }
  }

  const unsafe = new Set();
  walk(program, (node, parent) => {
    if (
      node.type !== "Identifier" ||
      !assertions.namespaces.has(node.name) ||
      allowedReferences.has(node)
    ) {
      return;
    }
    if (
      ["ImportDefaultSpecifier", "ImportNamespaceSpecifier", "ImportSpecifier"].includes(
        parent?.type,
      )
    ) {
      return;
    }
    if (
      ["MemberExpression", "OptionalMemberExpression"].includes(parent?.type) &&
      parent.computed === false &&
      parent.property === node
    ) {
      return;
    }
    if (
      ["MethodDefinition", "Property", "PropertyDefinition"].includes(parent?.type) &&
      parent.computed === false &&
      parent.key === node &&
      parent.shorthand !== true
    ) {
      return;
    }
    unsafe.add(node.name);
  });
  // Node exposes the same mutable strict assertion object through multiple import forms.
  if (unsafe.size > 0) {
    for (const name of assertions.namespaces) {
      unsafe.add(name);
    }
  }
  return unsafe;
}

function walkEagerChain(value, visit, seen) {
  if (typeof value !== "object" || value === null || seen.has(value)) {
    return false;
  }
  if (
    [
      "ParenthesizedExpression",
      "TSAsExpression",
      "TSNonNullExpression",
      "TSSatisfiesExpression",
      "TSTypeAssertion",
    ].includes(value.type)
  ) {
    seen.add(value);
    if (visit(value) === false) {
      return false;
    }
    return walkEagerChain(value.expression, visit, seen);
  }
  if (value.type === "ChainExpression") {
    seen.add(value);
    if (visit(value) === false) {
      return false;
    }
    return walkEagerChain(value.expression, visit, seen);
  }
  if (value.type === "CallExpression") {
    seen.add(value);
    if (visit(value) === false) {
      return false;
    }
    const calleeMayShortCircuit = walkEagerChain(value.callee, visit, seen);
    if (!calleeMayShortCircuit && value.optional !== true) {
      for (const argument of value.arguments ?? []) {
        walkEagerExpression(argument, visit, seen);
      }
    }
    return calleeMayShortCircuit || value.optional === true;
  }
  if (["MemberExpression", "OptionalMemberExpression"].includes(value.type)) {
    seen.add(value);
    if (visit(value) === false) {
      return false;
    }
    const objectMayShortCircuit = walkEagerChain(value.object, visit, seen);
    if (!objectMayShortCircuit && value.optional !== true && value.computed === true) {
      walkEagerExpression(value.property, visit, seen);
    }
    return objectMayShortCircuit || value.optional === true;
  }
  walkEagerExpression(value, visit, seen);
  return false;
}

function walkEagerExpression(value, visit, seen = new Set()) {
  if (typeof value !== "object" || value === null || seen.has(value)) {
    return;
  }
  seen.add(value);
  if (visit(value) === false) {
    return;
  }
  if (value.type === "ChainExpression") {
    walkEagerChain(value.expression, visit, seen);
    return;
  }
  if (value.type === "ConditionalExpression") {
    walkEagerExpression(value.test, visit, seen);
    return;
  }
  if (value.type === "LogicalExpression") {
    walkEagerExpression(value.left, visit, seen);
    return;
  }
  if (
    ["TSAsExpression", "TSNonNullExpression", "TSSatisfiesExpression", "TSTypeAssertion"].includes(
      value.type,
    )
  ) {
    walkEagerExpression(value.expression, visit, seen);
    return;
  }
  if (value.type === "AssignmentExpression") {
    if (!["&&=", "||=", "??="].includes(value.operator)) {
      walkEagerExpression(value.right, visit, seen);
    }
    return;
  }
  if (["MetaProperty", "UpdateExpression"].includes(value.type)) {
    return;
  }
  if (value.type?.startsWith("TS")) {
    return;
  }
  for (const [field, child] of Object.entries(value)) {
    const staticPropertyKey =
      field === "key" &&
      value.computed !== true &&
      ["MethodDefinition", "Property", "PropertyDefinition"].includes(value.type);
    const staticMemberName =
      field === "property" &&
      value.computed !== true &&
      ["MemberExpression", "OptionalMemberExpression"].includes(value.type);
    if (staticPropertyKey || staticMemberName) {
      continue;
    }
    if (Array.isArray(child)) {
      for (const entry of child) {
        walkEagerExpression(entry, visit, seen);
      }
    } else {
      walkEagerExpression(child, visit, seen);
    }
  }
}

function observedRuntimeImportSources(
  program,
  testCallbacks,
  importedAssertions,
  unsafeNamespaces,
) {
  const importedRuntime = importedRuntimeBindings(program);
  const sources = new Set();
  for (const callback of testCallbacks) {
    const locals = callbackLocalBindings(callback);
    const assertions = {
      functions: new Map(
        [...importedAssertions.functions].filter(
          ([name]) => !locals.has(name) && !unsafeNamespaces.has(name),
        ),
      ),
      namespaces: new Set(
        [...importedAssertions.namespaces].filter(
          (name) => !locals.has(name) && !unsafeNamespaces.has(name),
        ),
      ),
    };
    const runtimeBindings = new Map([...importedRuntime].filter(([name]) => !locals.has(name)));
    for (const candidate of directAssertionCalls(callback, assertions)) {
      if (candidate.call.arguments?.some((argument) => argument?.type === "SpreadElement")) {
        continue;
      }
      const evidenceArguments = ASSERTION_VALUE_ARGUMENTS.get(candidate.method) ?? [];
      for (const index of evidenceArguments) {
        const argument = candidate.call.arguments?.[index];
        if (argument === undefined) {
          continue;
        }
        walkEagerExpression(argument, (value) => {
          if (
            [
              "ArrowFunctionExpression",
              "ClassDeclaration",
              "ClassExpression",
              "FunctionDeclaration",
              "FunctionExpression",
            ].includes(value.type)
          ) {
            return false;
          }
          if (value.type === "Identifier" && runtimeBindings.has(value.name)) {
            sources.add(runtimeBindings.get(value.name));
          }
          return undefined;
        });
      }
    }
  }
  return [...sources];
}

function staticModuleDependencies(program) {
  const dependencies = [];
  const importedBindings = new Map();
  for (const node of program.body) {
    if (
      node.type !== "ImportDeclaration" ||
      node.importKind === "type" ||
      typeof node.source?.value !== "string"
    ) {
      continue;
    }
    for (const specifier of node.specifiers ?? []) {
      if (specifier.importKind === "type" || specifier.local?.name === undefined) {
        continue;
      }
      const importedName =
        specifier.type === "ImportDefaultSpecifier"
          ? "default"
          : specifier.type === "ImportNamespaceSpecifier"
            ? "*"
            : syntaxName(specifier.imported);
      if (importedName !== undefined) {
        importedBindings.set(specifier.local.name, {
          importedName,
          specifier: node.source.value,
        });
      }
    }
  }
  for (const node of program.body) {
    const typeOnlySpecifiers =
      node.specifiers?.length > 0 &&
      node.specifiers.every(
        (specifier) => specifier.importKind === "type" || specifier.exportKind === "type",
      );
    if (
      node.type === "ImportDeclaration" &&
      node.importKind !== "type" &&
      !typeOnlySpecifiers &&
      typeof node.source?.value === "string"
    ) {
      dependencies.push({ kind: "import", specifier: node.source.value });
    }
    if (
      node.type === "ExportAllDeclaration" &&
      node.exportKind !== "type" &&
      typeof node.source?.value === "string"
    ) {
      dependencies.push({
        kind: "export",
        specifier: node.source.value,
        exportAll: true,
        exportedName: syntaxName(node.exported),
      });
    }
    if (
      node.type === "ExportNamedDeclaration" &&
      node.exportKind !== "type" &&
      !typeOnlySpecifiers &&
      typeof node.source?.value === "string"
    ) {
      for (const specifier of node.specifiers ?? []) {
        const importedName = syntaxName(specifier.local);
        const exportedName = syntaxName(specifier.exported);
        if (
          specifier.exportKind !== "type" &&
          importedName !== undefined &&
          exportedName !== undefined
        ) {
          dependencies.push({
            kind: "export",
            specifier: node.source.value,
            exportAll: false,
            importedName,
            exportedName,
          });
        }
      }
    }
    if (
      node.type === "ExportNamedDeclaration" &&
      node.source === null &&
      node.exportKind !== "type"
    ) {
      for (const specifier of node.specifiers ?? []) {
        const imported = importedBindings.get(syntaxName(specifier.local));
        const exportedName = syntaxName(specifier.exported);
        if (
          specifier.exportKind === "type" ||
          imported === undefined ||
          exportedName === undefined
        ) {
          continue;
        }
        dependencies.push({
          kind: "export",
          specifier: imported.specifier,
          exportAll: imported.importedName === "*",
          importedName: imported.importedName === "*" ? undefined : imported.importedName,
          exportedName,
        });
      }
    }
    if (node.type === "ExportDefaultDeclaration" && node.declaration?.type === "Identifier") {
      const imported = importedBindings.get(node.declaration.name);
      if (imported !== undefined) {
        dependencies.push({
          kind: "export",
          specifier: imported.specifier,
          exportAll: imported.importedName === "*",
          importedName: imported.importedName === "*" ? undefined : imported.importedName,
          exportedName: "default",
          syntheticBinding: true,
        });
      }
    }
  }
  return dependencies;
}

function hasRuntimeAssertionReexport(program) {
  return program.body.some((node) => {
    if (
      !["ExportAllDeclaration", "ExportNamedDeclaration"].includes(node.type) ||
      !ASSERTION_MODULES.has(node.source?.value) ||
      node.exportKind === "type"
    ) {
      return false;
    }
    if (node.type === "ExportAllDeclaration") {
      return true;
    }
    return node.specifiers?.some((specifier) => specifier.exportKind !== "type") === true;
  });
}

export function analyzeSource(filename, source) {
  const errors = new Set();
  for (const [pattern, label] of SOURCE_DIRECTIVES) {
    if (pattern.test(source)) {
      errors.add(label);
    }
  }

  let result;
  try {
    result = parseSync(filename, source, { sourceType: "module" });
  } catch (error) {
    return {
      errors: [
        `source cannot be parsed by Oxc: ${error instanceof Error ? error.message : String(error)}`,
      ],
      hasExecutableCode: false,
      hasRuntimeImplementation: false,
      exportedRuntimeImplementationNames: [],
      localRuntimeExportNames: [],
      localRuntimeExportBindings: [],
      hasTestRegistration: false,
      observedRuntimeImportSources: [],
      staticModuleDependencies: [],
      dynamicModuleImports: [],
      program: undefined,
    };
  }
  for (const error of result.errors.filter((error) => error.severity === "Error")) {
    errors.add(`source cannot be parsed by Oxc: ${error.message}`);
  }
  const importedTestBindings = testBindings(result.program);
  const testCallbacks = registeredTestCallbacks(result.program, importedTestBindings);
  if (hasRuntimeAssertionReexport(result.program)) {
    errors.add(ASSERTION_NAMESPACE_REEXPORT);
  }
  const importedAssertions = assertionBindings(result.program);
  const unsafeNamespaces = unsafeAssertionNamespaces(
    result.program,
    testCallbacks,
    importedAssertions,
  );
  if (unsafeNamespaces.size > 0) {
    errors.add(ASSERTION_NAMESPACE_ESCAPE);
  }
  const staticDependencies = staticModuleDependencies(result.program);
  const runtimeImplementationNames = exportedRuntimeImplementationNames(result.program);
  const runtimeExportBindings = localRuntimeExportBindings(result.program);
  const runtimeExportNames = [
    ...new Set(runtimeExportBindings.map((binding) => binding.exportedName)),
  ];
  const inertInspections = inertInspectionNodes(result.program, filename);
  const dynamicModuleImports = [];
  walk(result.program, (node, parent) => {
    // `typeof name` in a type position is erased; it reads nothing at runtime.
    if (node.type === "TSTypeQuery") return false;
    if (node.type === "ImportExpression") {
      dynamicModuleImports.push(node);
      errors.add(DYNAMIC_MODULE_LOADING);
    }
    if (node.type === "Identifier") {
      const label = FORBIDDEN_RUNTIME_IDENTIFIERS.get(node.name);
      if (label !== undefined && !inertInspections.has(node)) {
        errors.add(label);
      }
    }
    if (
      node.type === "MemberExpression" &&
      (typeof node.property?.value === "string" || typeof node.property?.name === "string")
    ) {
      const property = node.property.value ?? node.property.name;
      const label =
        FORBIDDEN_RUNTIME_IDENTIFIERS.get(property) ?? REFLECTIVE_RUNTIME_PROPERTIES.get(property);
      if (label !== undefined && !inertInspections.has(node)) {
        errors.add(label);
      }
    }
    if (
      node.type === "Property" &&
      parent?.type === "ObjectPattern" &&
      (typeof node.key?.value === "string" || typeof node.key?.name === "string")
    ) {
      const property = node.key.value ?? node.key.name;
      const label =
        FORBIDDEN_RUNTIME_IDENTIFIERS.get(property) ?? REFLECTIVE_RUNTIME_PROPERTIES.get(property);
      if (label !== undefined) {
        errors.add(label);
      }
    }
    if (node.computed === true && !inertInspections.has(node)) {
      errors.add(COMPUTED_RUNTIME_PROPERTY_ACCESS);
    }
  });

  const hasTestRegistration = testCallbacks.length > 0;

  return {
    errors: [...errors],
    hasExecutableCode: result.program.body.some(
      (node) => runtimeDeclaration(node) || node.type === "ExpressionStatement",
    ),
    hasRuntimeImplementation: runtimeImplementationNames.length > 0,
    exportedRuntimeImplementationNames: runtimeImplementationNames,
    localRuntimeExportNames: runtimeExportNames,
    localRuntimeExportBindings: runtimeExportBindings,
    hasTestRegistration,
    observedRuntimeImportSources: observedRuntimeImportSources(
      result.program,
      testCallbacks,
      importedAssertions,
      unsafeNamespaces,
    ),
    staticModuleDependencies: staticDependencies,
    dynamicModuleImports,
    program: result.program,
  };
}
