export const auraAction = (framework, request) => {
  return new Promise((resolve, reject) => {
    try {
      if (request.params) {
        let params;

        if (request.jsonify) {
          params = Object.keys(request.params).reduce((acc, key) => {
            acc[key] = JSON.stringify(request.params[key]);

            return acc;
          }, {});
        } else {
          params = request.params;
        }

        request.method.setParams(params);
      }

      request.method.setCallback(this, function (response) {
        if (response.getState() !== "SUCCESS") {
          reject(response.getError());

          return;
        }

        const payload = response.getReturnValue();

        resolve(request.jsonify ? JSON.parse(payload) : payload);
      });

      framework.enqueueAction(request.method);
    } catch (e) {
      reject(e);
    }
  });
};

const messagesOf = (errors) => errors.map(({ message }) => message);

const fieldMessagesOf = (fieldErrors) => Object.values(fieldErrors).flatMap(messagesOf);

export const extractErrorMessages = (errors) =>
  [errors]
    .flat()
    .filter(Boolean)
    .flatMap((error) => {
      if (typeof error === "string") {
        return error;
      }

      // Aura actions reject with the error bodies themselves, without the `body` wrapper LWC uses.
      const body = error.body ?? error;

      if (Array.isArray(body)) {
        return messagesOf(body);
      }

      if (body.pageErrors?.length) {
        return messagesOf(body.pageErrors);
      }

      if (body.fieldErrors && Object.keys(body.fieldErrors).length) {
        return fieldMessagesOf(body.fieldErrors);
      }

      if (body.output?.errors?.length) {
        return messagesOf(body.output.errors);
      }

      if (body.output?.fieldErrors && Object.keys(body.output.fieldErrors).length) {
        return fieldMessagesOf(body.output.fieldErrors);
      }

      return body.message ?? error.message ?? error.statusText;
    })
    .filter(Boolean);

export const getUrlQueryParam = (name, url = document.location) => {
  return new URL(url).searchParams.get(name);
};

export const getUrlQueryParams = (names, url = document.location) => {
  const params = new URL(url).searchParams;

  return names.reduce((acc, name) => {
    acc[name] = params.get(name);
    return acc;
  }, {});
};

export const untanglePageReference = ({ state: { inContextOfRef: base64 } }) => {
  return JSON.parse(window.atob(base64.startsWith("1.") ? base64.substring(2) : base64));
};

export const validate = (values, validateAll = false) => {
  let valid = true;

  values.forEach((input) => {
    if (!valid && !validateAll) {
      return;
    }

    if (input.reportValidity) {
      if (!input.reportValidity()) valid = false;

      return;
    }

    if (input.checkValidity) {
      if (input.checkValidity()) {
        return;
      }

      input.showHelpMessageIfInvalid();

      valid = false;
    }
  });

  return valid;
};
