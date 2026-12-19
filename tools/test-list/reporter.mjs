import {relative} from "node:path";

export const line = (event, cwd) => {
  const {data} = event;
  const result = event.type === "test:fail" ? "fail" : data.skip ? "skip" : "pass";
  return `${result} ${relative(cwd, data.file)} > ${data.name}\n`;
};

export default async function* reporter(source) {
  for await (const event of source) {
    if ((event.type === "test:pass" || event.type === "test:fail") && event.data.details?.type !== "suite") {
      yield line(event, process.cwd());
    }
  }
}
