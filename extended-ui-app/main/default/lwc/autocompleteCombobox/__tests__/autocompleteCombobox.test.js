import { createElement } from "lwc";
import AutocompleteCombobox from "c/autocompleteCombobox";

const flush = () => Promise.resolve();

function mount(props = {}) {
  const element = createElement("c-autocomplete-combobox", { is: AutocompleteCombobox });
  Object.assign(element, { delay: 0, minimum: 0, ...props });
  document.body.appendChild(element);
  return element;
}

// Opens the listbox and answers the lookup with the given results.
async function open(element, results) {
  element.addEventListener("lookup", (event) => event.detail.success(results));
  element.shadowRoot.querySelector(".slds-combobox__input").click();
  jest.runAllTimers();
  await flush();
}

const label = (element) => element.shadowRoot.querySelector("label");
const items = (element) =>
  [...element.shadowRoot.querySelectorAll(".slds-listbox__item")]
    .slice(1)
    .map((item) => item.querySelector("h3")?.textContent ?? item.firstChild.dataset.value);

describe("c-autocomplete-combobox", () => {
  beforeEach(() => jest.useFakeTimers());

  afterEach(() => {
    while (document.body.firstChild) document.body.removeChild(document.body.firstChild);
    jest.useRealTimers();
  });

  it("names the combobox with a visible label", () => {
    const element = mount({ label: "Lead Field" });

    expect(label(element).classList).not.toContain("slds-assistive-text");
    expect(
      element.shadowRoot.querySelector('[role="combobox"]').getAttribute("aria-labelledby")
    ).toBe(label(element).id);
  });

  it("keeps a hidden label for assistive technology", () => {
    const element = mount({ label: "Lead Field", variant: "label-hidden" });

    expect(label(element).textContent.trim()).toBe("Lead Field");
    expect(label(element).classList).toContain("slds-assistive-text");
  });

  it("heads each run of grouped results and leaves ungrouped results bare", async () => {
    const element = mount();

    await open(element, [
      { label: "Plain", value: "plain" },
      { label: "Email", value: "Email", group: "Contact" },
      { label: "Name", value: "Name", group: "Contact" },
      { label: "Revenue", value: "Account.AnnualRevenue", group: "Related Account" }
    ]);

    expect(items(element)).toEqual([
      "plain",
      "Contact",
      "Email",
      "Name",
      "Related Account",
      "Account.AnnualRevenue"
    ]);
  });

  it("looks up again when reopened after its options change", async () => {
    const element = mount({ options: [{ label: "Active", value: "Active__c" }] });
    element.addEventListener("lookup", (event) => event.detail.success(element.options));
    const reopen = async () => {
      element.shadowRoot.querySelector(".slds-combobox__input").click();
      jest.runAllTimers();
      await flush();
    };

    await reopen();
    element.options = [{ label: "Name", value: "Name" }];
    await reopen();

    expect(items(element)).toEqual(["Name"]);
  });

  it("keeps showing a value that its new options do not offer", async () => {
    const element = mount({ options: [{ label: "Active", value: "Active__c" }], value: "Gone__c" });

    element.options = [{ label: "Name", value: "Name" }];
    await flush();

    expect(element.shadowRoot.querySelector(".slds-truncate").textContent.trim()).toBe("Gone__c");
  });

  it("looks up terms containing pattern characters", async () => {
    const element = mount();
    const options = [
      { label: "Name (Name)", value: "Name" },
      { label: "Phone", value: "Phone" }
    ];
    element.addEventListener("lookup", (event) =>
      event.detail.success(options.filter((option) => option.label.includes(event.detail.term)))
    );
    element.shadowRoot.querySelector(".slds-combobox__input").click();
    jest.runAllTimers();
    await flush();

    const input = element.shadowRoot.querySelector("input");
    input.value = "(";
    input.dispatchEvent(new CustomEvent("input"));
    jest.runAllTimers();
    await flush();

    expect(items(element)).toEqual(["Name"]);
  });

  describe("keyboard", () => {
    const options = [
      { label: "Email", value: "Email", group: "Contact" },
      { label: "Fax", value: "Fax", group: "Contact", disabled: true },
      { label: "Name", value: "Name", group: "Contact" }
    ];
    const trigger = (element) => element.shadowRoot.querySelector(".slds-combobox__input");
    const input = (element) => element.shadowRoot.querySelector("input");
    const expanded = (element) =>
      element.shadowRoot.querySelector('[role="combobox"]').getAttribute("aria-expanded");
    const press = async (target, key) => {
      target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      jest.runAllTimers();
      await flush();
    };
    const activeOption = (element) =>
      element.shadowRoot.querySelector(
        `[id="${input(element).getAttribute("aria-activedescendant")}"]`
      )?.dataset.value;

    beforeAll(() => {
      Element.prototype.scrollIntoView = jest.fn();
    });

    afterAll(() => {
      delete Element.prototype.scrollIntoView;
    });

    function mountWithOptions(props) {
      const element = mount({ options, ...props });
      element.addEventListener("lookup", (event) => event.detail.success(options));
      return element;
    }

    it("is reachable with Tab unless disabled", () => {
      expect(trigger(mountWithOptions()).getAttribute("tabindex")).toBe("0");
      expect(trigger(mountWithOptions({ disabled: true })).hasAttribute("tabindex")).toBe(false);
    });

    it("opens with ArrowDown and chooses an enabled option with the arrow keys and Enter", async () => {
      const element = mountWithOptions();
      const change = jest.fn();
      element.addEventListener("change", change);

      await press(trigger(element), "ArrowDown");

      expect(expanded(element)).toBe("true");

      await press(input(element), "ArrowDown");
      await press(input(element), "ArrowDown");

      expect(activeOption(element)).toBe("Name");

      await press(input(element), "ArrowDown");

      expect(activeOption(element)).toBe("Email");

      await press(input(element), "ArrowUp");
      await press(input(element), "Enter");

      expect(change.mock.calls.map(([event]) => event.detail.value)).toEqual(["Name"]);
      expect(expanded(element)).toBe("false");
      expect(element.shadowRoot.activeElement).toBe(trigger(element));
    });

    it("does not choose a highlighted option from the previous search", async () => {
      const element = mountWithOptions();
      const change = jest.fn();
      element.addEventListener("change", change);

      await press(trigger(element), "ArrowDown");
      await press(input(element), "ArrowDown");
      input(element).value = "N";
      input(element).dispatchEvent(new CustomEvent("input"));
      input(element).dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
      );

      expect(change).not.toHaveBeenCalled();
    });

    it("closes with Escape without choosing and returns focus", async () => {
      const element = mountWithOptions({ value: "Email" });
      const change = jest.fn();
      element.addEventListener("change", change);

      await press(trigger(element), "Enter");
      await press(input(element), "ArrowDown");
      await press(input(element), "Escape");

      expect(change).not.toHaveBeenCalled();
      expect(expanded(element)).toBe("false");
      expect(element.shadowRoot.activeElement).toBe(trigger(element));
    });

    it("clears the value with Delete", async () => {
      const element = mountWithOptions({ value: "Email" });
      const change = jest.fn();
      element.addEventListener("change", change);

      await press(trigger(element), "Delete");

      expect(change.mock.calls.map(([event]) => event.detail.value)).toEqual([""]);
    });
  });

  it("does not select a group header", async () => {
    const element = mount();
    const change = jest.fn();
    element.addEventListener("change", change);

    await open(element, [{ label: "Email", value: "Email", group: "Contact" }]);
    element.shadowRoot
      .querySelector(".slds-listbox__option-header")
      .dispatchEvent(new CustomEvent("mousedown", { bubbles: true }));

    expect(change).not.toHaveBeenCalled();
  });
});
