/** Combined with the other kind rules into the page owner's single sheet. */
export const layoutCss = `
@layer plugin-look {
  .plugin-look {
    --plugin-look-default-surface: #ffffff; --plugin-look-default-panel: #f3f4f6;
    --plugin-look-default-text: #111827; --plugin-look-default-muted: #4b5563;
    --plugin-look-default-accent: #1d4ed8; --plugin-look-default-onAccent: #ffffff;
    --plugin-look-default-border: #6b7280; --plugin-look-default-focus: #1d4ed8;
    --plugin-look-default-danger: #b91c1c; --plugin-look-default-success: #166534;
    --plugin-look-default-warning: #92400e;
    box-sizing: border-box; min-width: 0; overflow-wrap: anywhere; font-family: var(--plugin-font, system-ui, sans-serif);
  }
  .plugin-look[data-plugin-look-dark="true"] {
    --plugin-look-default-surface: #111827; --plugin-look-default-panel: #1f2937;
    --plugin-look-default-text: #f9fafb; --plugin-look-default-muted: #d1d5db;
    --plugin-look-default-accent: #93c5fd; --plugin-look-default-onAccent: #111827;
    --plugin-look-default-border: #9ca3af; --plugin-look-default-focus: #93c5fd;
    --plugin-look-default-danger: #fca5a5; --plugin-look-default-success: #86efac;
    --plugin-look-default-warning: #fcd34d;
  }
  .plugin-look-stack, .plugin-look-row {
    display: flex; gap: var(--plugin-look-gap, 0); padding: var(--plugin-look-padding, 0);
    border-radius: var(--plugin-look-radius, 0); background: var(--plugin-look-background, transparent);
    min-width: var(--plugin-look-min-width, 0); max-width: var(--plugin-look-max-width, none);
  }
  .plugin-look-stack { flex-direction: column; }
  .plugin-look-row { flex-direction: row; }
  .plugin-look[data-border="true"] { border: 1px solid var(--plugin-look-border); }
  .plugin-look[data-align="start"] { align-items: flex-start; }
  .plugin-look[data-align="center"] { align-items: center; }
  .plugin-look[data-align="end"] { align-items: flex-end; }
  .plugin-look[data-align="stretch"] { align-items: stretch; }
  .plugin-look[data-justify="start"] { justify-content: flex-start; }
  .plugin-look[data-justify="center"] { justify-content: center; }
  .plugin-look[data-justify="end"] { justify-content: flex-end; }
  .plugin-look[data-justify="between"] { justify-content: space-between; }
  .plugin-look[data-grow="true"] { flex-grow: 1; }
  .plugin-look[data-wrap="true"] { flex-wrap: wrap; }
  .plugin-look-text { display: block; color: var(--plugin-look-color, var(--plugin-text, var(--plugin-look-default-text)));
    overflow-wrap: anywhere; font-size: var(--plugin-font-size-medium, 1rem); }
  .plugin-look-text[data-align="start"] { text-align: start; }
  .plugin-look-text[data-align="center"] { text-align: center; }
  .plugin-look-text[data-align="end"] { text-align: end; }
  .plugin-look-text[data-size="small"] { font-size: var(--plugin-font-size-small, 0.875rem); }
  .plugin-look-text[data-size="large"] { font-size: var(--plugin-font-size-large, 1.25rem); }
  .plugin-look-text[data-weight="strong"] { font-weight: var(--plugin-font-weight-strong, 700); }
  .plugin-look-action, .plugin-look-card button, .plugin-look-list button, .plugin-look-form button, .plugin-look-tabs button, .plugin-look-table button {
    font: inherit; color: var(--plugin-look-color, var(--plugin-text, var(--plugin-look-default-text)));
    background: var(--plugin-look-background, var(--plugin-panel, var(--plugin-look-default-panel)));
    border: 1px solid var(--plugin-look-border, var(--plugin-border, var(--plugin-look-default-border)));
    border-radius: var(--plugin-look-radius, var(--plugin-radius-small, 0.25rem));
    padding: var(--plugin-space-small, 0.25rem) var(--plugin-space-medium, 0.75rem); max-width: 100%;
  }
  .plugin-look-action[data-tone="primary"] { color: var(--plugin-look-color, var(--plugin-onAccent, var(--plugin-look-default-onAccent)));
    background: var(--plugin-look-background, var(--plugin-accent, var(--plugin-look-default-accent))); }
  .plugin-look-action[data-tone="danger"] { color: var(--plugin-look-color, var(--plugin-danger, var(--plugin-look-default-danger))); }
  .plugin-look-action[data-size="small"] { font-size: var(--plugin-font-size-small, 0.875rem); }
  .plugin-look-action[data-size="large"] { font-size: var(--plugin-font-size-large, 1.25rem); }
  .plugin-look-action:focus-visible, .plugin-look button:focus-visible {
    outline: 2px solid var(--plugin-focus, var(--plugin-look-default-focus)); outline-offset: 2px;
  }
  .plugin-look-table-scroll { max-width: 100%; overflow: auto; }
  .plugin-look-table table { border-collapse: collapse; max-width: 100%; }
  .plugin-look-table th, .plugin-look-table td { padding: var(--plugin-space-small, 0.25rem); overflow-wrap: anywhere; }
  .plugin-look-table [data-align="start"] { text-align: start; }
  .plugin-look-table [data-align="center"] { text-align: center; }
  .plugin-look-table [data-align="end"] { text-align: end; }
  .plugin-look-image { display: inline-block; width: var(--plugin-look-width, auto); height: var(--plugin-look-height, auto);
    max-width: 100%; overflow-wrap: anywhere; color: var(--plugin-text, var(--plugin-look-default-text)); }
  .plugin-look-image img { max-width: 100%; }
  .plugin-look-field label { display: flex; flex-direction: column; gap: var(--plugin-space-small, 0.25rem); }
  .plugin-look-field input, .plugin-look-field textarea, .plugin-look-field select {
    box-sizing: border-box; max-width: 100%; font: inherit;
    color: var(--plugin-text, var(--plugin-look-default-text)); background: var(--plugin-surface, var(--plugin-look-default-surface));
    border: 1px solid var(--plugin-border, var(--plugin-look-default-border));
    border-radius: var(--plugin-radius-small, 0.25rem); padding: var(--plugin-space-small, 0.25rem);
  }
  .plugin-look-field[data-size="small"] { font-size: var(--plugin-font-size-small, 0.875rem); }
  .plugin-look-field[data-size="large"] { font-size: var(--plugin-font-size-large, 1.25rem); }
  .plugin-look-action:disabled, .plugin-look-field :disabled { opacity: var(--plugin-disabled-opacity, 0.55); }
  .plugin-look-field [aria-invalid="true"] { border-color: var(--plugin-danger, var(--plugin-look-default-danger)); }
  .plugin-look-field [role="alert"] { color: var(--plugin-danger, var(--plugin-look-default-danger)); }
  .plugin-look-field [aria-readonly="true"] { cursor: default; }
  .plugin-look-tabs [role="tablist"] { display: flex; flex-wrap: wrap; gap: var(--plugin-space-small, 0.25rem); }
  .plugin-look-tabs [aria-selected="true"] { color: var(--plugin-onAccent, var(--plugin-look-default-onAccent));
    background: var(--plugin-accent, var(--plugin-look-default-accent)); }
  .plugin-look-card { border: 1px solid var(--plugin-border, var(--plugin-look-default-border));
    padding: var(--plugin-space-medium, 0.75rem); border-radius: var(--plugin-radius-small, 0.25rem); }
  .plugin-look-list-empty { display: none; }
  .plugin-look-list-content:empty + .plugin-look-list-empty { display: block; }
  .plugin-look-form [role="alert"] { color: var(--plugin-danger, var(--plugin-look-default-danger)); }
  @media (forced-colors: active) {
    .plugin-look-action { color: ButtonText; background: ButtonFace; border-color: ButtonText; }
    .plugin-look-action:disabled, .plugin-look-field :disabled { color: GrayText; opacity: 1; }
  }
  .plugin-look-status { color: var(--plugin-text, var(--plugin-look-default-text)); }
  .plugin-look-status[data-tone="success"] { color: var(--plugin-success, var(--plugin-look-default-success)); }
  .plugin-look-status[data-tone="warning"] { color: var(--plugin-warning, var(--plugin-look-default-warning)); }
  .plugin-look-status[data-tone="danger"] { color: var(--plugin-danger, var(--plugin-look-default-danger)); }
  .plugin-look-status progress { accent-color: var(--plugin-accent, var(--plugin-look-default-accent)); max-width: 100%; }
  .plugin-look-text[data-lines="true"] { display: -webkit-box; -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--plugin-look-lines); overflow: hidden; }
}
`
