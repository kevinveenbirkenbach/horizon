import {execFileSync} from "node:child_process";
import {readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";

const REQUEST =
  "/usr/local/openresty/openssl3/bin/openssl req -config request.cnf -x509 -days 2" +
  " -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes";

const authority = (name) =>
  `${REQUEST} -keyout ${name}.key -out ${name}.crt -subj /CN=${name} -addext basicConstraints=critical,CA:TRUE`;

const leaf = ({name, signer, hosts}) =>
  `${REQUEST} -keyout ${name}.key -out ${name}.crt -CA ${signer}.crt -CAkey ${signer}.key -subj /CN=${name}` +
  ` -addext basicConstraints=critical,CA:FALSE -addext subjectAltName=${hosts.map((host) => `DNS:${host}`).join(",")}`;

export const createCertificates = ({image, folder, authorities, leaves}) => {
  writeFileSync(join(folder, "request.cnf"), "[req]\ndistinguished_name = name\n[name]\n");
  const script = [...authorities.map(authority), ...leaves.map(leaf)].join("\n");
  const user = `${process.getuid()}:${process.getgid()}`;
  const mount = ["-v", `${folder}:/certificates`, "-w", "/certificates"];
  execFileSync("docker", ["run", "--rm", "--network", "none", "--user", user, ...mount, image, "sh", "-ec", script], {stdio: "pipe"});
  const read = (file) => readFileSync(join(folder, file));
  return Object.fromEntries(
    [...authorities, ...leaves.map(({name}) => name)].map((name) => [name, {cert: read(`${name}.crt`), key: read(`${name}.key`)}]),
  );
};
