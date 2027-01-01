import type { Props } from "@extension-foundation/core/ui";
import type { PluginClient } from "@extension-foundation/host/client";
import type { Components } from "@extension-foundation/host/react";
import { useId, type ReactNode } from "react";

function Field(props: Props["field"]): ReactNode {
  const id = useId();
  const error = props.error === undefined ? null : <span role="alert">{props.error}</span>;
  if (props.type === "switch") return <label>{props.label}<input type="checkbox" checked={props.value} disabled={props.disabled} readOnly={props.readOnly}
    onChange={event => props.onChange?.(event.currentTarget.checked)} />{error}</label>;
  if (props.type === "choice") return <label>{props.label}<select value={props.value} disabled={props.disabled || props.readOnly}
    onChange={event => props.onChange?.(event.currentTarget.value)}>{props.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>{error}</label>;
  if (props.type === "number") return <label>{props.label}<input type="number" value={props.value ?? ""} disabled={props.disabled} readOnly={props.readOnly}
    onChange={event => props.onChange?.(event.currentTarget.value === "" ? undefined : event.currentTarget.valueAsNumber)} />{error}</label>;
  if (props.type === "long-text") return <div><label htmlFor={id}>{props.label}</label><textarea id={id} value={props.value} disabled={props.disabled} readOnly={props.readOnly}
    onChange={event => props.onChange?.(event.currentTarget.value)} />{error}</div>;
  return <label>{props.label}<input type={props.type === "date" ? "date" : "text"} value={props.value} disabled={props.disabled} readOnly={props.readOnly}
    onChange={event => props.onChange?.(event.currentTarget.value)} />{error}</label>;
}

/** The fixture's HTML adapters. The client and Host continue to own state and commands. */
export function standardComponents(client: PluginClient, report: (message: string) => void): Components {
  return {
    stack: ({ children }) => <div className="stack">{children}</div>,
    row: ({ children }) => <div className="row">{children}</div>,
    text: ({ children }) => <span>{children}</span>,
    action: props => <button type="button" disabled={props.disabled || props.busy} aria-busy={props.busy}
      onClick={() => { if (props.onPress !== undefined) props.onPress(); else void client.runPrepared(props.run).catch(() => report("Action failed")); }}>{props.label}</button>,
    field: Field,
    list: ({ label, children, onMore }) => <section aria-label={label}>{children}{onMore === undefined ? null : <button onClick={onMore}>More</button>}</section>,
    section: ({ title, children }) => <section><h3>{title}</h3>{children}</section>,
    card: ({ title, children, onPress }) => <article><h3>{onPress === undefined ? title : <button onClick={onPress}>{title}</button>}</h3>{children}</article>,
    form: ({ submitLabel, busy, error, children, onSubmit }) => <form onSubmit={event => { event.preventDefault(); onSubmit(); }}>{children}{error === undefined ? null : <p role="alert">{error}</p>}<button type="submit" disabled={busy}>{submitLabel}</button></form>,
    tabs: ({ items, value, onChange }) => <div role="tablist">{items.map(item => <button key={item.id} role="tab" aria-selected={value === item.id} onClick={() => onChange(item.id)}>{item.label}</button>)}</div>,
    table: ({ label, columns, rows, onRowPress }) => <table><caption>{label}</caption><thead><tr>{columns.map(column => <th key={column.id}>{column.label}</th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}>{columns.map(column => <td key={column.id}>{onRowPress === undefined ? row.cells[column.id] : <button onClick={() => onRowPress(row.id)}>{row.cells[column.id]}</button>}</td>)}</tr>)}</tbody></table>,
    image: ({ source, label, width, height }) => <img src={source} alt={label} width={width} height={height} />,
    status: ({ label, progress }) => <div role="status">{label}{progress === undefined ? null : <progress value={progress} max={1} />}</div>,
  };
}
