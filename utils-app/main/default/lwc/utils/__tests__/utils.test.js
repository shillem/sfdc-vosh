import { extractErrorMessages } from "c/utils";

describe("extractErrorMessages", () => {
  it.each([
    ["a string", "Boom.", ["Boom."]],
    ["a JavaScript error", new Error("Boom."), ["Boom."]],
    ["an Apex error", { body: { message: "Apex failed." } }, ["Apex failed."]],
    [
      "UI API read errors",
      { body: [{ message: "First." }, { message: "Second." }] },
      ["First.", "Second."]
    ],
    [
      "Apex DML page errors",
      { body: { message: "Generic.", pageErrors: [{ message: "Page." }], fieldErrors: {} } },
      ["Page."]
    ],
    [
      "Apex DML field errors",
      {
        body: {
          pageErrors: [],
          fieldErrors: { Name: [{ message: "Name." }], Email: [{ message: "Email." }] }
        }
      },
      ["Name.", "Email."]
    ],
    [
      "UI API DML page errors",
      { body: { message: "Generic.", output: { errors: [{ message: "Output." }] } } },
      ["Output."]
    ],
    [
      "UI API DML field errors",
      {
        body: {
          message: "Generic.",
          output: { errors: [], fieldErrors: { Name: [{ message: "Name." }] } }
        }
      },
      ["Name."]
    ],
    [
      "Aura action errors",
      [
        { message: "", pageErrors: [{ message: "Page." }] },
        { fieldErrors: { Name: [{ message: "Name." }] } },
        { message: "Plain." }
      ],
      ["Page.", "Name.", "Plain."]
    ],
    ["an HTTP status", { status: 404, statusText: "Not Found" }, ["Not Found"]],
    ["several errors", ["One.", { body: { message: "Two." } }], ["One.", "Two."]]
  ])("extracts the messages of %s", (_, error, expected) => {
    expect(extractErrorMessages(error)).toEqual(expected);
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["an error without a message", {}],
    ["an empty message", { body: { message: "" } }]
  ])("returns no messages for %s", (_, error) => {
    expect(extractErrorMessages(error)).toEqual([]);
  });
});
