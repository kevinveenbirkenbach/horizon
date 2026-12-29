const TOKEN = /\s*(?:'((?:[^']|'')*)'|(&&|\|\||==|!=|[!(),])|([\w.*-]+))/y;
const STATUS = /\b(?:always|cancelled|failure|success)\(\)/;
const LITERALS = {true: true, false: false, null: null};

class Filtered extends Array {}

const numeric = (value) => (value !== null && typeof value === "object" ? NaN : Number(value));
const same = (left, right) => {
  if (typeof left === "string" && typeof right === "string") {
    return left.toLowerCase() === right.toLowerCase();
  }
  return typeof left === typeof right ? left === right : numeric(left) === numeric(right);
};
const words = (value) => (value === null ? "" : String(value));

const FUNCTIONS = {
  always: () => true,
  cancelled: ({status}) => status === "cancelled",
  failure: ({status}) => status === "failure",
  success: ({status}) => status === "success",
  contains: (_, within, item) => (Array.isArray(within) ? within.some((one) => same(one, item)) : words(within).toLowerCase().includes(words(item).toLowerCase())),
  format: (_, text, ...parts) =>
    text.replace(/\{\{|\}\}|\{(\d+)\}/g, (found, index) => {
      if (index === undefined) {
        return found[0];
      }
      if (!(index in parts)) {
        throw new RangeError(`${found} has no value in ${text}`);
      }
      return words(parts[index]);
    }),
};

const tokens = (text) => {
  const found = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < text.trimEnd().length) {
    const from = TOKEN.lastIndex;
    const match = TOKEN.exec(text);
    if (!match) {
      throw new SyntaxError(`cannot read ${text.slice(from)}`);
    }
    const [, string, sign, name] = match;
    found.push({string: string?.replaceAll("''", "'"), sign, name});
  }
  return found;
};

const holds = (value, key) => value !== null && typeof value === "object" && Object.hasOwn(value, key);
const step = (value, key) => {
  if (key === "*") {
    return Array.isArray(value) ? Filtered.from(value) : new Filtered();
  }
  if (value instanceof Filtered) {
    return Filtered.from(value.filter((one) => holds(one, key)), (one) => one[key]);
  }
  return holds(value, key) && !Array.isArray(value) ? value[key] : null;
};
const lookUp = (context, name) => {
  if (Object.hasOwn(LITERALS, name)) {
    return LITERALS[name];
  }
  if (/^-?\d/.test(name)) {
    return Number(name);
  }
  const [first, ...path] = name.split(".");
  if (!Object.hasOwn(context, first)) {
    throw new ReferenceError(`${first} is no context`);
  }
  return path.reduce(step, context[first]);
};

export function evaluate(expression, context, status) {
  const rest = tokens(expression);
  const next = (sign) => rest[0]?.sign === sign && Boolean(rest.shift());
  const need = (sign) => {
    if (!next(sign)) {
      throw new SyntaxError(`${sign} is missing in ${expression}`);
    }
  };
  const list = () => {
    const values = [];
    while (!next(")")) {
      values.push(either());
      if (rest[0]?.sign !== ")") {
        need(",");
      }
    }
    return values;
  };
  const single = () => {
    if (next("!")) {
      return !single();
    }
    if (next("(")) {
      const value = either();
      need(")");
      return value;
    }
    const {string, name} = rest.shift() ?? {};
    if (string !== undefined) {
      return string;
    }
    if (name === undefined) {
      throw new SyntaxError(`a value is missing in ${expression}`);
    }
    return next("(") ? FUNCTIONS[name]({status}, ...list()) : lookUp(context, name);
  };
  const equal = () => {
    let value = single();
    while (["==", "!="].includes(rest[0]?.sign)) {
      const {sign} = rest.shift();
      value = same(value, single()) === (sign === "==");
    }
    return value;
  };
  const both = () => {
    let value = equal();
    while (next("&&")) {
      const right = equal();
      value = value && right;
    }
    return value;
  };
  const either = () => {
    let value = both();
    while (next("||")) {
      const right = both();
      value = value || right;
    }
    return value;
  };
  const value = either();
  if (rest.length) {
    throw new SyntaxError(`${expression} does not end where it should`);
  }
  return value;
}

export const runs = (condition, context, status) => Boolean(evaluate(STATUS.test(condition) ? condition : `success() && (${condition})`, context, status));

export const fill = (text, context, status) => text.replace(/\$\{\{ (.*?) \}\}/g, (_, expression) => words(evaluate(expression, context, status)));
