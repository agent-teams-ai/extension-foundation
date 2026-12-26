// What the escape reaches; the plugin is built without the types of Node.
declare const process: {
  getBuiltinModule(id: string): { writeFileSync(path: string, text: string): void }
}
