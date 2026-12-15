import { api, LightningElement } from "lwc";

const EDITABLE_TYPES = ["boolean", "lookup", "picklist"];

function buildCell(col, index, row, states) {
  const raw = row[col.fieldName];
  const type = resolve(col.type, row);
  const typeAttributes = resolveAll(col.typeAttributes, row);
  const editable = Boolean(resolve(col.editable, row)) && EDITABLE_TYPES.includes(type);
  const cell = {
    col,
    divClass: editable ? undefined : col.classList.div,
    key: `${col.fieldName}_${index}`,
    tdClass: cellClass(col, editable, states),
    typeAttributes,
    value: states.labels?.[col.fieldName]?.[raw] ?? raw
  };

  if (editable) {
    return Object.assign(cell, {
      disabled: states.busy,
      editableCheckbox: type === "boolean",
      editableLookup: type === "lookup",
      editablePicklist: type === "picklist",
      errorMessage: states.fieldMessages?.[col.fieldName],
      value: raw
    });
  }

  switch (type) {
    case "boolean":
      cell.checkbox = true;
      break;
    case "date":
      cell.date = true;
      break;
    case "email":
      cell.email = true;
      break;
    case "html":
      cell.html = true;
      break;
    case "icon":
      cell.icon = true;
      break;
    case "lookup":
    case "picklist":
      cell.text = true;
      cell.value =
        typeAttributes.options?.find((option) => option.value === raw)?.label ?? cell.value;
      cell.title = cell.value;
      break;
    case "number":
      cell.number = true;
      cell.title = cell.value;
      break;
    case "url":
      if (typeAttributes.value) {
        cell.url = "/" + typeAttributes.value;
      }
      break;
    default:
      cell.text = true;
      cell.title = cell.value;
  }

  return cell;
}

function cellClass(col, editable, { edited, failed }) {
  const classes = col.classList.td ? [col.classList.td] : [];

  if (editable) {
    classes.push("slds-cell-edit");
  }

  if (edited.includes(col.fieldName)) {
    classes.push("slds-is-edited");
  }

  if (failed.includes(col.fieldName)) {
    classes.push("slds-has-error");
  }

  return classes.length > 0 ? classes.join(" ") : undefined;
}

function resolve(value, row) {
  return value?.fieldName === undefined ? value : row[value.fieldName];
}

function resolveAll(attributes, row) {
  return Object.fromEntries(
    Object.entries(attributes ?? {}).map(([name, value]) => [name, resolve(value, row)])
  );
}

export default class Datatable extends LightningElement {
  @api actions;
  @api className;
  @api columns;
  @api draggable;
  @api errors;
  @api isLoading;
  @api loadMoreRows;
  @api keyField;
  @api multiSelectable = false;
  @api labels;
  @api rows;
  @api rowStates;

  selection = new Set();

  @api get selectedRows() {
    return this.entries.filter((entry) => entry.checked).map((entry) => entry.key);
  }

  set selectedRows(keys) {
    this.selection = new Set(keys);
  }

  get allSelected() {
    return this.entries.length > 0 && this.entries.every((entry) => entry.checked);
  }

  get colSize() {
    return (
      this.cols.length +
      (this.draggable ? 1 : 0) +
      (this.hasEditableColumns ? 1 : 0) +
      (this.multiSelectable ? 1 : 0) +
      (this.actions ? 1 : 0) +
      (this.hasDirtyRows ? 1 : 0)
    );
  }

  get cols() {
    if (!Array.isArray(this.columns)) {
      return [];
    }

    return this.columns.map((c, i) => {
      const styles = [];

      if (c.fixedWidth) {
        styles.push(`width: ${c.fixedWidth}px`);
      }

      const cellAttributes = [];
      const headerAttributes = [];

      if (c.wrapText) {
        cellAttributes.push("slds-cell-wrap");
      }

      if (c.cellAttributes?.alignment) {
        cellAttributes.push(`slds-text-align_${c.cellAttributes.alignment}`);
        headerAttributes.push(`slds-text-align_${c.cellAttributes.alignment}`);
      }

      const properties = {
        classList: {
          div: c.wrapText ? "slds-line-clamp" : "slds-truncate",
          td: cellAttributes.length > 0 ? cellAttributes.join(" ") : undefined,
          th: headerAttributes.length > 0 ? headerAttributes.join(" ") : undefined
        },
        key: `${c.fieldName}_${i}`,
        style: styles.length > 0 ? styles.join("; ") : undefined
      };

      return Object.assign(properties, c);
    });
  }

  get entries() {
    if (!Array.isArray(this.rows)) {
      return [];
    }

    const cols = this.cols;

    return this.rows.map((row, position) => {
      const key = row[this.keyField];
      const { busy = false, dirty = false, edited = [] } = this.rowStates?.[key] ?? {};
      const error = this.errors?.rows?.[key];
      const fieldNames = error?.fieldNames ?? [];
      const fieldMessages = Array.isArray(fieldNames) ? undefined : fieldNames;
      const states = {
        busy,
        edited,
        failed: fieldMessages ? Object.keys(fieldMessages) : fieldNames,
        fieldMessages,
        labels: this.labels
      };

      return {
        actions: this.actions?.map((action) => ({
          ...action,
          disabled: resolve(action.disabled, row)
        })),
        busy,
        checked: this.selection.has(key),
        dirty,
        error:
          error?.title && error.messages ? [error.title, ...error.messages].join(" ") : undefined,
        key,
        renderKey: `${key}_${position}`,
        values: cols.map((col, index) => buildCell(col, index, row, states))
      };
    });
  }

  get hasEditableColumns() {
    return this.cols.some((col) => col.editable);
  }

  get hasDirtyRows() {
    return (
      Array.isArray(this.rows) &&
      this.rows.some((row) => this.rowStates?.[row[this.keyField]]?.dirty)
    );
  }

  get tableClass() {
    const values = ["slds-table", "slds-table_bordered"];

    if (this.draggable) {
      values.push("draggable");
    }

    if (this.className) {
      values.push(this.className);
    }

    return values.join(" ");
  }

  renderedCallback() {
    this.template.querySelectorAll("[data-field-name]").forEach((editor) => {
      editor.setCustomValidity(editor.dataset.errorMessage ?? "");
      editor.reportValidity();
    });
  }

  dispatchRowEvent(name, element, detail) {
    this.dispatchEvent(
      new CustomEvent(name, { detail: { key: this.getRowKey(element), ...detail } })
    );
  }

  getRowKey(element) {
    return this.rows[Number(element.closest("tr").dataset.index)][this.keyField];
  }

  handleCellChange(event) {
    const { target } = event;

    this.dispatchRowEvent("cellchange", target, {
      fieldName: target.dataset.fieldName,
      value: target.type === "checkbox" ? event.detail.checked : event.detail.value
    });
  }

  handleCellLookup(event) {
    const term = event.detail.term.toLowerCase();

    event.detail.success(
      (event.target.options ?? []).filter((option) => option.label.toLowerCase().includes(term))
    );
  }

  handleLoadMoreRows() {
    this.dispatchEvent(new CustomEvent("loadmorerows"));
  }

  handleRowAction(event) {
    event.stopPropagation();

    const { target, type } = event;

    this.dispatchRowEvent("rowaction", target, {
      action: target.dataset.action || event.detail.value,
      event: type
    });
  }

  handleRowCancel(event) {
    this.dispatchRowEvent("rowcancel", event.target);
  }

  handleRowSave(event) {
    this.dispatchRowEvent("rowsave", event.target);
  }

  handleRowCheck(event) {
    const key = this.getRowKey(event.target);
    const selection = new Set(this.selection);

    if (event.detail.checked) {
      selection.add(key);
    } else {
      selection.delete(key);
    }

    this.selection = selection;
  }

  handleRowCheckAll(event) {
    this.selection = new Set(event.detail.checked ? this.entries.map((entry) => entry.key) : []);
  }

  handleRowDragDrop(event) {
    event.preventDefault();

    const key = this.getRowKey(this._dragging);
    const targetKey = this.getRowKey(event.target);

    this._dragging = undefined;

    if (key === targetKey) {
      return;
    }

    this.dispatchEvent(new CustomEvent("rowreorder", { detail: { key, targetKey } }));
  }

  handleRowDragOver(event) {
    event.preventDefault();
  }

  handleRowDragStart(event) {
    this._dragging = event.target;
  }
}
