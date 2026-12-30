import { expect, it } from "vitest";
import { parseNumber } from "./parseNumber";

it.each([
  ["72,5", 72.5],
  ["72.5", 72.5],
  ["2.025", 2025],
  ["1.234.567,5", 1234567.5],
  ["0.025", 0.025],
  ["2,125", 2.125],
  ["10,", 10],
  [",5", 0.5],
  ["-3", -3],
  [" 80 ", 80],
  ["", null],
  ["abc", null],
  ["1,2,3", null],
  ["-", null],
  ["-5", -5],
  ["−2,5", -2.5],
  ["+5", 5],
])("liest %j als %j", (text, expected) => {
  expect(parseNumber(text)).toBe(expected);
});
