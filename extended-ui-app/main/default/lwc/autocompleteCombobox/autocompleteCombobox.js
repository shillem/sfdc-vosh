import { api, LightningElement } from "lwc";

export default class AutocompleteCombobox extends LightningElement {
  @api delay = 500;
  @api disabled = false;
  @api fieldLevelHelp;
  @api label;
  @api length = 5;
  @api messageWhenValueMissing = "Complete this field.";
  @api minimum = 3;
  @api name;
  @api placeholder;
  readOnly = false;
  @api required = false;
  @api variant = "standard";

  activeValue;
  expanded = false;
  focused = false;
  loading = false;
  results = [];
  selection = {};

  _options;
  _value;

  validationCustomMessage;
  validationInvalid = false;
  validationMessage;

  get active() {
    return !(this.disabled || this.readOnly);
  }

  get activeOptionId() {
    return this.items.find((item) => item.active)?.id;
  }

  get comboboxClass() {
    return (
      "slds-input slds-combobox__input slds-combobox__input-value" +
      (this.disabled ? " slds-is-disabled" : "")
    );
  }

  get comboboxIcon() {
    return this.empty ? "utility:down" : "utility:close";
  }

  get comboboxIconClass() {
    return (
      "slds-input__icon slds-input__icon_right" + (this.empty ? "" : " slds-input__icon_clickable")
    );
  }

  get dropdownClass() {
    return (
      "slds-combobox slds-dropdown-trigger slds-dropdown-trigger_click" +
      (this.expanded ? " slds-is-open" : "")
    );
  }

  get empty() {
    return !(typeof this.value === "string" && this.value.length > 0);
  }

  // Inserts a header before each run of results sharing a group; callers order results by group.
  get items() {
    const items = [];
    let group;

    this.results.forEach((result) => {
      if (result.group && result.group !== group) {
        items.push({ header: true, key: `group:${result.group}`, label: result.group });
      }

      group = result.group;

      const active = result.value === this.activeValue;

      items.push({
        ...result,
        active,
        containerClass: result.containerClass + (active ? " slds-has-focus" : ""),
        id: `option-${items.length}`,
        key: result.value
      });
    });

    return items;
  }

  get labelClass() {
    return (
      "slds-form-element__label" + (this.variant === "label-hidden" ? " slds-assistive-text" : "")
    );
  }

  get inputPlaceholder() {
    return this.minimum > 0 ? `Type at least ${this.minimum} chars to search` : "Type to search";
  }

  get listboxClass() {
    return `slds-dropdown slds-dropdown_length-${this.length} slds-dropdown_fluid`;
  }

  @api get options() {
    return this._options;
  }

  set options(values) {
    this._options = values;
    this.currentTerm = undefined;

    if (!Array.isArray(values) || this.empty) {
      this.selection = {};

      return;
    }

    this.selectValue(this._value);
  }

  get selectableValues() {
    return this.results.filter((result) => !result.disabled).map((result) => result.value);
  }

  get triggerTabIndex() {
    return this.active ? "0" : undefined;
  }

  @api get validity() {
    const state = {
      customError:
        typeof this.validationCustomMessage === "string" && this.validationCustomMessage.length > 0,
      valueMissing: this.required && this.empty
    };

    state.valid = !Object.values(state).some((bool) => bool);

    return state;
  }

  @api get value() {
    return this._value;
  }

  set value(val) {
    this.selectValue(val);
  }

  @api checkValidity() {
    return this.validity.valid;
  }

  @api clearCache() {
    this.currentTerm = undefined;
    this.results = [];
  }

  choose(value) {
    if (value !== this.value) {
      this.selectValue(value);
      this.fireValueChange(value);
    }
  }

  close() {
    this.expanded = false;
    this.refs.trigger.focus();
  }

  connectedCallback() {
    this.classList.add("slds-form-element");

    if (this.variant === "label-stacked") {
      this.classList.add("slds-form-element_stacked");
    }
  }

  fireValueChange(value) {
    this.dispatchEvent(new CustomEvent("change", { detail: { value } }));
  }

  handleComboboxIconClick(event) {
    if (this.empty) {
      return;
    }

    event.preventDefault();

    this.selectValue("");
    this.fireValueChange("");
  }

  handleComboboxFocus(event) {
    if (this.disabled || (!this.empty && event.target.classList.contains("slds-input__icon"))) {
      return;
    }

    this.open();
  }

  handleComboboxKeyDown(event) {
    if (!this.active) {
      return;
    }

    if (["ArrowDown", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      this.open();
    } else if (["Backspace", "Delete"].includes(event.key) && !this.empty) {
      event.preventDefault();
      this.selectValue("");
      this.fireValueChange("");
    }
  }

  handleInputBlur() {
    // eslint-disable-next-line @lwc/lwc/no-async-operation
    setTimeout(() => {
      this.expanded = false;
    }, 200);

    this.reportValidity();
  }

  handleInputChange(event) {
    this.lookup(event.target.value);
  }

  handleInputKeyDown(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      this.moveActive(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Escape") {
      this.close();
    } else if (event.key === "Enter" && this.activeValue !== undefined) {
      event.preventDefault();
      this.choose(this.activeValue);
      this.close();
    } else if (event.key === "Enter") {
      this.lookup(event.target.value, true);
    }
  }

  handleInputMouseDown(event) {
    event.stopPropagation();
  }

  handleListboxMouseDown(event) {
    event.preventDefault();
  }

  handleOptionClick(event) {
    if (event.currentTarget.getAttribute("aria-disabled") === "true") {
      return;
    }

    event.stopPropagation();

    this.choose(event.currentTarget.dataset.value);
  }

  lookup(term, force = false) {
    if (term === this.currentTerm && !force) {
      return;
    }

    this.currentTerm = term;
    this.activeValue = undefined;

    if (term.length < this.minimum) {
      this.results = [];

      return;
    }

    if (this.lookupTimeout) {
      clearTimeout(this.lookupTimeout);
    }

    this.loading = true;

    // eslint-disable-next-line @lwc/lwc/no-async-operation
    this.lookupTimeout = setTimeout(() => {
      const re = new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
      const matcher = (value) => value.replace(re, "<mark>$1</mark>");
      const transformResult = ({ disabled, group, icon, meta, label, value }) => {
        return {
          containerClass: meta
            ? "slds-media slds-listbox__option slds-listbox__option_entity slds-listbox__option_has-meta"
            : "slds-media slds-listbox__option slds-listbox__option_plain slds-media_small",
          disabled: typeof disabled === "boolean" ? disabled : false,
          group,
          icon,
          iconClass: typeof disabled === "boolean" ? "slds-icon_disabled" : "",
          label,
          label_matched: typeof label === "string" ? matcher(label) : label,
          meta,
          meta_matched: typeof meta === "string" ? matcher(meta) : meta,
          selected: value === this.value,
          value
        };
      };

      this.dispatchEvent(
        new CustomEvent("lookup", {
          detail: {
            failure: (error) => {
              this.results = [transformResult({ disabled: true, label: error })];

              this.lookupTimeout = null;
              this.loading = false;
            },
            success: (results) => {
              const dressed = results.map(transformResult);

              if (dressed.length === 0) {
                const message = transformResult({
                  disabled: true,
                  label: "No results found",
                  value: "NA"
                });

                dressed.push(message);
              }

              this.results = dressed;
              this.activeValue = undefined;
              this.expanded = true;

              this.lookupTimeout = null;
              this.loading = false;
            },
            term
          }
        })
      );
    }, this.delay);
  }

  moveActive(step) {
    const values = this.selectableValues;

    if (values.length === 0) {
      return;
    }

    const index = values.indexOf(this.activeValue);
    const next = index === -1 ? (step > 0 ? 0 : values.length - 1) : index + step;

    this.activeValue = values[(next + values.length) % values.length];
    this.scrollToActive = true;
  }

  open() {
    this.activeValue = undefined;
    this.expanded = true;
    this.focused = true;

    if (this.minimum > 0) {
      this.results = [];

      return;
    }

    this.lookup("");
  }

  renderedCallback() {
    if (this.focused) {
      const input = this.template.querySelector(".slds-listbox__option_term input");

      input.value = "";
      input.focus();

      this.focused = false;
    }

    if (this.scrollToActive) {
      this.template.querySelector(".slds-has-focus").scrollIntoView({ block: "nearest" });
      this.scrollToActive = false;
    }

    if (this.hasRendered) {
      return;
    }

    const listbox = this.refs.listbox;
    const input = this.template.querySelector(".slds-combobox__input-value");
    input.setAttribute("aria-controls", listbox.id);

    this.hasRendered = true;
  }

  @api reportValidity() {
    const state = this.validity;

    this.validationInvalid = !state.valid;
    this.validationMessage = state.valid
      ? ""
      : state.customError
        ? this.validationCustomMessage
        : this.messageWhenValueMissing;

    if (this.validationInvalid) {
      this.classList.add("slds-has-error");
    } else {
      this.classList.remove("slds-has-error");
    }

    return state.valid;
  }

  selectValue(val) {
    this._value = val;

    const findValueOn = (token, values) => {
      const match = values.find((element) => element.value === token);

      if (!match) {
        return false;
      }

      this.selection = match;

      return true;
    };

    if (
      findValueOn(val, this.results) ||
      (Array.isArray(this._options) && findValueOn(val, this._options))
    ) {
      return;
    }

    this.selection = {
      label: val
    };
  }

  @api setCustomValidity(message) {
    this.validationCustomMessage = message;
  }
}
