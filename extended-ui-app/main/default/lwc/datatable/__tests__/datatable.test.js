import { createElement } from "@lwc/engine-dom";
import Datatable from "c/datatable";

const flushPromises = () => Promise.resolve();

async function mount(properties) {
  const element = createElement("c-datatable", { is: Datatable });
  Object.assign(element, { keyField: "code" }, properties);
  document.body.appendChild(element);
  await flushPromises();
  return element;
}

const rowElements = (element) => element.shadowRoot.querySelectorAll("tbody tr[data-index]");

function listen(element, name) {
  const handler = jest.fn();
  element.addEventListener(name, handler);
  return handler;
}

describe("c-datatable", () => {
  afterEach(() => {
    jest.useRealTimers();
    while (document.body.firstChild) {
      document.body.removeChild(document.body.firstChild);
    }
  });

  it("renders configured columns and row values", async () => {
    const element = await mount({
      columns: [
        { label: "Name", fieldName: "name" },
        { label: "Status", fieldName: "status" }
      ],
      rows: [{ code: "row-1", name: "Acme", status: "Active" }]
    });

    const headers = Array.from(element.shadowRoot.querySelectorAll("thead th span")).map(
      (header) => header.textContent
    );
    const values = Array.from(element.shadowRoot.querySelectorAll("lightning-formatted-text")).map(
      (value) => value.value
    );

    expect(headers).toEqual(["Name", "Status"]);
    expect(values).toEqual(["Acme", "Active"]);
  });

  it("renders rows that share a key without an LWC key error", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});

    try {
      const element = await mount({
        columns: [{ label: "Name", fieldName: "name" }],
        rows: [
          { code: "same", name: "First" },
          { code: "same", name: "Second" }
        ]
      });

      expect(
        Array.from(element.shadowRoot.querySelectorAll("lightning-formatted-text")).map(
          (value) => value.value
        )
      ).toEqual(["First", "Second"]);
      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });

  it("resolves field references in type attributes per row and keeps literal values", async () => {
    const element = await mount({
      columns: [
        {
          label: "Name",
          fieldName: "name",
          type: "url",
          typeAttributes: { value: { fieldName: "recordId" }, target: "_blank" }
        },
        {
          fieldName: "status",
          type: "icon",
          typeAttributes: { iconName: { fieldName: "statusIcon" }, size: "small" }
        }
      ],
      rows: [
        { code: 1, name: "Acme", recordId: "001A", statusIcon: "utility:success" },
        { code: 2, name: "Globex", statusIcon: "utility:error" }
      ]
    });
    const [acme, globex] = rowElements(element);

    const acmeLink = acme.querySelector("lightning-formatted-url");
    expect(acmeLink.value).toBe("/001A");
    expect(acmeLink.target).toBe("_blank");
    expect(acme.querySelector("lightning-icon").iconName).toBe("utility:success");
    expect(acme.querySelector("lightning-icon").size).toBe("small");

    expect(globex.querySelector("lightning-formatted-url")).toBeNull();
    expect(globex.querySelector("lightning-formatted-text").value).toBe("Globex");
    expect(globex.querySelector("lightning-icon").iconName).toBe("utility:error");
  });

  it("identifies the row by key in menu row actions", async () => {
    const element = await mount({
      actions: [{ label: "Edit", name: "edit" }],
      columns: [{ label: "Name", fieldName: "name" }],
      rows: [
        { code: 7, name: "Acme" },
        { code: 9, name: "Globex" }
      ]
    });
    const rowaction = listen(element, "rowaction");

    rowElements(element)[1]
      .querySelector("lightning-button-menu")
      .dispatchEvent(new CustomEvent("select", { detail: { value: "edit" } }));

    expect(rowaction.mock.calls[0][0].detail).toEqual({ action: "edit", event: "select", key: 9 });
  });

  it("disables menu items per row", async () => {
    const element = await mount({
      actions: [
        { label: "Edit", name: "edit", disabled: { fieldName: "locked" } },
        { label: "Delete", name: "delete", disabled: true },
        { label: "View", name: "view" }
      ],
      columns: [{ label: "Name", fieldName: "name" }],
      rows: [
        { code: 1, name: "Acme", locked: true },
        { code: 2, name: "Globex", locked: false }
      ]
    });

    const disabled = Array.from(rowElements(element)).map((row) =>
      Array.from(row.querySelectorAll("lightning-menu-item")).map((item) => Boolean(item.disabled))
    );

    expect(disabled).toEqual([
      [true, true, false],
      [false, true, false]
    ]);
  });

  it("identifies the row by key in icon hover actions", async () => {
    const element = await mount({
      columns: [{ type: "icon", typeAttributes: { action: "preview", iconName: "utility:info" } }],
      rows: [{ code: "a" }, { code: "b" }]
    });
    const rowaction = listen(element, "rowaction");
    const icon = rowElements(element)[1].querySelector("lightning-icon");

    icon.dispatchEvent(new CustomEvent("mouseenter"));
    icon.dispatchEvent(new CustomEvent("mouseleave"));

    expect(rowaction.mock.calls.map(([event]) => event.detail)).toEqual([
      { action: "preview", event: "mouseenter", key: "b" },
      { action: "preview", event: "mouseleave", key: "b" }
    ]);
  });

  it("identifies dragged and target rows by key when reordering", async () => {
    const element = await mount({
      columns: [{ label: "Name", fieldName: "name" }],
      draggable: true,
      rows: [
        { code: "a", name: "Acme" },
        { code: "b", name: "Globex" },
        { code: "c", name: "Initech" }
      ]
    });
    const rowreorder = listen(element, "rowreorder");
    const [first, , third] = rowElements(element);

    first.dispatchEvent(new CustomEvent("dragstart"));
    third.dispatchEvent(new CustomEvent("drop"));

    expect(rowreorder.mock.calls[0][0].detail).toEqual({ key: "a", targetKey: "c" });
  });

  it("returns the keys of preselected and checked rows", async () => {
    const element = await mount({
      columns: [{ label: "Name", fieldName: "name" }],
      multiSelectable: true,
      rows: [
        { code: 10, name: "Acme" },
        { code: 20, name: "Globex" },
        { code: 30, name: "Initech" }
      ],
      selectedRows: [10, 30]
    });
    const checkbox = rowElements(element)[1].querySelector("lightning-input");

    checkbox.dispatchEvent(new CustomEvent("change", { detail: { checked: true } }));
    await flushPromises();

    expect(element.selectedRows).toEqual([10, 20, 30]);
  });

  it("selects and clears every row from the header checkbox", async () => {
    const element = await mount({
      columns: [{ label: "Name", fieldName: "name" }],
      multiSelectable: true,
      rows: [
        { code: 1, name: "Acme" },
        { code: 2, name: "Globex" }
      ]
    });
    const all = element.shadowRoot.querySelector("thead lightning-input");

    all.dispatchEvent(new CustomEvent("change", { detail: { checked: true } }));
    await flushPromises();

    expect(element.selectedRows).toEqual([1, 2]);
    expect(all.checked).toBe(true);

    all.dispatchEvent(new CustomEvent("change", { detail: { checked: false } }));
    await flushPromises();

    expect(element.selectedRows).toEqual([]);
  });

  it("shows read-only boolean cells as checked or unchecked", async () => {
    const element = await mount({
      columns: [{ label: "Active", fieldName: "active", type: "boolean" }],
      rows: [
        { code: 1, active: true },
        { code: 2, active: false }
      ]
    });

    const checked = Array.from(rowElements(element)).map(
      (row) => row.querySelector("lightning-input").checked
    );

    expect(checked).toEqual([true, false]);
  });

  it("shows the raw value when a label map has no label for it", async () => {
    const element = await mount({
      columns: [{ label: "Status", fieldName: "status" }],
      labels: { status: { A: "Active" } },
      rows: [
        { code: 1, status: "A" },
        { code: 2, status: "X" }
      ]
    });

    const values = Array.from(rowElements(element)).map(
      (row) => row.querySelector("lightning-formatted-text").value
    );

    expect(values).toEqual(["Active", "X"]);
  });

  it("resolves the cell type per row", async () => {
    const element = await mount({
      columns: [{ label: "Value", fieldName: "value", type: { fieldName: "valueType" } }],
      rows: [
        { code: 1, value: 42, valueType: "number" },
        { code: 2, value: "Acme", valueType: "text" }
      ]
    });
    const [number, text] = rowElements(element);

    expect(number.querySelector("lightning-formatted-number").value).toBe(42);
    expect(text.querySelector("lightning-formatted-text").value).toBe("Acme");
  });

  describe("inline editing", () => {
    const options = [
      { label: "First Name", value: "FirstName", group: "Contact" },
      { label: "Last Name", value: "LastName", group: "Contact" },
      { label: "Account Name", value: "Name", group: "Related Account" }
    ];
    const columns = [
      {
        label: "Source",
        fieldName: "source",
        type: "lookup",
        editable: { fieldName: "editable" },
        typeAttributes: { options: { fieldName: "sourceOptions" } }
      },
      { label: "Active", fieldName: "active", type: "boolean", editable: { fieldName: "editable" } }
    ];
    const rows = () => [
      { code: "a", source: "LastName", active: true, editable: true, sourceOptions: options },
      { code: "b", source: "Name", active: false, editable: false, sourceOptions: options },
      { code: "c", source: "Gone", active: false, editable: false, sourceOptions: options }
    ];
    const cellClasses = (row) =>
      Array.from(row.querySelectorAll("td[data-label]")).map((cell) =>
        Array.from(cell.classList).filter((name) =>
          /^slds-(cell-edit|is-edited|has-error)$/.test(name)
        )
      );
    const controls = (row) =>
      Array.from(row.querySelectorAll("lightning-button-icon")).map(
        (button) => button.dataset.control
      );

    it("renders editable cells as inputs and read-only lookups as the option label or raw value", async () => {
      const element = await mount({ columns, rows: rows() });
      const [editable, readOnly, unknown] = rowElements(element);

      const combobox = editable.querySelector("c-autocomplete-combobox");
      expect(combobox.value).toBe("LastName");
      expect(combobox.options).toEqual(options);
      expect(editable.querySelector("lightning-input").checked).toBe(true);
      expect(editable.querySelector("lightning-input").disabled).toBe(false);

      expect(readOnly.querySelector("c-autocomplete-combobox")).toBeNull();
      expect(readOnly.querySelector("lightning-formatted-text").value).toBe("Account Name");
      expect(readOnly.querySelector("lightning-input").disabled).toBe(true);
      expect(unknown.querySelector("lightning-formatted-text").value).toBe("Gone");
    });

    it("filters lookup options by label and keeps their groups", async () => {
      const element = await mount({ columns, rows: rows() });
      const success = jest.fn();

      rowElements(element)[0]
        .querySelector("c-autocomplete-combobox")
        .dispatchEvent(new CustomEvent("lookup", { detail: { success, term: "NAME" } }));

      expect(success).toHaveBeenCalledWith(options);

      success.mockClear();
      rowElements(element)[0]
        .querySelector("c-autocomplete-combobox")
        .dispatchEvent(new CustomEvent("lookup", { detail: { success, term: "acc" } }));

      expect(success).toHaveBeenCalledWith([
        { label: "Account Name", value: "Name", group: "Related Account" }
      ]);
    });

    it("lists lookup options as soon as a lookup cell opens", async () => {
      jest.useFakeTimers();
      const element = await mount({ columns, rows: rows() });
      const combobox = rowElements(element)[0].querySelector("c-autocomplete-combobox");

      combobox.shadowRoot.querySelector(".slds-combobox__input-value").click();
      jest.runAllTimers();
      await flushPromises();

      expect(
        Array.from(combobox.shadowRoot.querySelectorAll("[role='option'][data-value]")).map(
          (option) => option.dataset.value
        )
      ).toEqual(["FirstName", "LastName", "Name"]);
    });

    it("reports cell changes with the row key, field and value", async () => {
      const element = await mount({
        columns,
        rows: [
          { code: 5, source: "LastName", active: true, editable: true, sourceOptions: options }
        ]
      });
      const cellchange = listen(element, "cellchange");
      const [row] = rowElements(element);

      row
        .querySelector("c-autocomplete-combobox")
        .dispatchEvent(new CustomEvent("change", { detail: { value: "Name" } }));
      row
        .querySelector("lightning-input")
        .dispatchEvent(new CustomEvent("change", { detail: { checked: false } }));

      expect(cellchange.mock.calls.map(([event]) => event.detail)).toEqual([
        { fieldName: "source", key: 5, value: "Name" },
        { fieldName: "active", key: 5, value: false }
      ]);
    });

    it("shows save and cancel only on dirty rows and reports them with the row key", async () => {
      const element = await mount({ columns, rows: rows(), rowStates: { b: { dirty: true } } });
      const rowsave = listen(element, "rowsave");
      const rowcancel = listen(element, "rowcancel");
      const [clean, dirty] = rowElements(element);

      expect(controls(clean)).toEqual([]);
      expect(controls(dirty)).toEqual(["save", "cancel"]);

      dirty.querySelector('[data-control="save"]').click();
      dirty.querySelector('[data-control="cancel"]').click();

      expect(rowsave.mock.calls[0][0].detail).toEqual({ key: "b" });
      expect(rowcancel.mock.calls[0][0].detail).toEqual({ key: "b" });
    });

    it("disables the inputs and controls of a busy row only", async () => {
      const element = await mount({
        actions: [{ label: "Edit", name: "edit" }],
        columns,
        rows: rows().map((row) => ({ ...row, editable: true })),
        rowStates: { a: { busy: true, dirty: true }, b: { dirty: true } }
      });
      const disabled = (row) =>
        Array.from(
          row.querySelectorAll(
            "c-autocomplete-combobox, lightning-input, lightning-button-icon, lightning-button-menu"
          )
        ).map((control) => control.disabled);
      const [busy, idle] = rowElements(element);

      expect(disabled(busy)).toEqual([true, true, true, true, true]);
      expect(disabled(idle)).toEqual([false, false, false, false, false]);
    });

    it("renders editable picklists as comboboxes, read-only ones as the option label, and reports changes", async () => {
      const stages = [
        { label: "Open", value: "open" },
        { label: "Closed Won", value: "won" }
      ];
      const element = await mount({
        columns: [
          {
            label: "Stage",
            fieldName: "stage",
            type: "picklist",
            editable: { fieldName: "editable" },
            typeAttributes: { options: stages }
          }
        ],
        rows: [
          { code: "a", stage: "open", editable: true },
          { code: "b", stage: "won", editable: false },
          { code: "c", stage: "open", editable: true }
        ],
        rowStates: { c: { busy: true } }
      });
      const cellchange = listen(element, "cellchange");
      const [editable, readOnly, busy] = rowElements(element);
      const picklist = editable.querySelector("lightning-combobox");

      expect([picklist.value, picklist.options, picklist.disabled]).toEqual([
        "open",
        stages,
        false
      ]);
      expect(readOnly.querySelector("lightning-combobox")).toBeNull();
      expect(readOnly.querySelector("lightning-formatted-text").value).toBe("Closed Won");
      expect(busy.querySelector("lightning-combobox").disabled).toBe(true);

      picklist.dispatchEvent(new CustomEvent("change", { detail: { value: "won" } }));

      expect(cellchange.mock.calls[0][0].detail).toEqual({
        fieldName: "stage",
        key: "a",
        value: "won"
      });
    });

    it("keeps editable cells of an idle row enabled despite disabled or placeholder type attributes", async () => {
      const element = await mount({
        columns: columns.map((col) => ({
          ...col,
          typeAttributes: { ...col.typeAttributes, disabled: true, placeholder: "Pick one" }
        })),
        rows: [{ code: "a", editable: true, sourceOptions: options }]
      });
      const [row] = rowElements(element);
      const lookup = row.querySelector("c-autocomplete-combobox");

      expect(lookup.disabled).toBe(false);
      expect(lookup.placeholder).toBeUndefined();
      expect(row.querySelector("lightning-input").disabled).toBe(false);
    });

    it("marks editable cells and the cells listed as edited", async () => {
      const element = await mount({
        columns,
        rows: rows(),
        rowStates: { a: { dirty: true, edited: ["active"] } }
      });
      const [edited, readOnly] = rowElements(element);

      expect(cellClasses(edited)).toEqual([
        ["slds-cell-edit"],
        ["slds-cell-edit", "slds-is-edited"]
      ]);
      expect(cellClasses(readOnly)).toEqual([[], []]);
    });

    it("shows a row error with a title and messages behind an error icon on that row only", async () => {
      const element = await mount({
        columns,
        errors: {
          rows: {
            a: { title: "We found 2 errors.", messages: ["Choose a source.", "Try again."] },
            b: { messages: ["Untitled errors are not shown."] }
          }
        },
        rows: rows()
      });
      const icons = Array.from(rowElements(element)).map((row) => {
        const icon = row.querySelector("lightning-helptext");
        return icon && [icon.iconVariant, icon.content];
      });

      expect(icons).toEqual([
        ["error", "We found 2 errors. Choose a source. Try again."],
        null,
        null
      ]);
    });

    it("marks only the cells an error lists, not the edited ones", async () => {
      const element = await mount({
        columns,
        errors: {
          rows: {
            a: { title: "Rejected.", messages: [], fieldNames: ["active"] },
            b: { title: "Rejected.", messages: [] }
          }
        },
        rows: rows(),
        rowStates: {
          a: { dirty: true, edited: ["source"] },
          b: { dirty: true, edited: ["source"] }
        }
      });
      const [listed, unlisted] = rowElements(element);

      expect(cellClasses(listed)).toEqual([
        ["slds-cell-edit", "slds-is-edited"],
        ["slds-cell-edit", "slds-has-error"]
      ]);
      expect(cellClasses(unlisted)).toEqual([["slds-is-edited"], []]);
    });

    it("reports a field's own error message on its editor until the error clears", async () => {
      const element = await mount({
        columns,
        errors: {
          rows: { a: { title: "Rejected.", messages: [], fieldNames: { source: "Pick another." } } }
        },
        rows: rows()
      });
      const lookupOf = () => rowElements(element)[0].querySelector("c-autocomplete-combobox");
      await flushPromises();

      expect(cellClasses(rowElements(element)[0])).toEqual([
        ["slds-cell-edit", "slds-has-error"],
        ["slds-cell-edit"]
      ]);
      expect(lookupOf().validity.valid).toBe(false);
      expect(lookupOf().shadowRoot.textContent).toContain("Pick another.");

      element.errors = {};
      await flushPromises();
      await flushPromises();

      expect(lookupOf().validity.valid).toBe(true);
      expect(lookupOf().shadowRoot.textContent).not.toContain("Pick another.");
      expect(rowElements(element)[0].querySelector("lightning-helptext")).toBeNull();
    });

    it("renders a table without editable columns or row states as read-only", async () => {
      const element = await mount({
        actions: [{ label: "Edit", name: "edit" }],
        columns: columns.map((column) => ({ ...column, editable: undefined })),
        rows: rows()
      });

      expect(element.shadowRoot.querySelector("c-autocomplete-combobox")).toBeNull();
      expect(element.shadowRoot.querySelector("lightning-button-icon")).toBeNull();
      expect(element.shadowRoot.querySelectorAll("thead th")).toHaveLength(3);
      expect(element.shadowRoot.querySelectorAll("tbody tr")).toHaveLength(3);
      expect(
        Array.from(element.shadowRoot.querySelectorAll("lightning-input")).every(
          (input) => input.disabled
        )
      ).toBe(true);
      expect(
        Array.from(element.shadowRoot.querySelectorAll("lightning-formatted-text")).map(
          (text) => text.value
        )
      ).toEqual(["Last Name", "Account Name", "Gone"]);
      expect(Array.from(rowElements(element)).flatMap(cellClasses)).toEqual([
        [],
        [],
        [],
        [],
        [],
        []
      ]);
    });
  });

  it("spans every column with the load more row", async () => {
    const element = await mount({
      actions: [{ label: "Edit", name: "edit" }],
      columns: [
        { label: "Name", fieldName: "name" },
        { label: "Active", fieldName: "active", type: "boolean", editable: true }
      ],
      draggable: true,
      loadMoreRows: true,
      multiSelectable: true,
      rows: [{ code: 1, name: "Acme" }]
    });

    expect(element.shadowRoot.querySelector("tbody td[colspan]").getAttribute("colspan")).toBe("6");
  });

  it("asks for more rows when Load More is pressed", async () => {
    const element = await mount({
      columns: [{ label: "Name", fieldName: "name" }],
      loadMoreRows: true,
      rows: [{ code: 1, name: "Acme" }]
    });
    const handler = jest.fn();
    element.addEventListener("loadmorerows", handler);

    Array.from(element.shadowRoot.querySelectorAll("tbody lightning-button"))
      .find((button) => button.label === "Load More")
      .click();

    expect(handler).toHaveBeenCalledTimes(1);
  });
});
