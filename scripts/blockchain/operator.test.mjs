import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { Wallet, Transaction } from "ethers";
import { seal, unlock, sign } from "./operator.mjs";

test("portable V3 round trip, password rejection and Sepolia-only transaction signature", async () => {
  const original = Wallet.createRandom();
  const pass = randomBytes(32).toString("hex");
  const encoded = await seal(original, pass);
  assert.equal(JSON.parse(encoded).version, 3);
  const restored = await unlock(encoded, pass);
  assert.equal(restored.address, original.address);
  await assert.rejects(unlock(encoded, pass + "x"));
  const request = {
    type: 2,
    chainId: 11155111,
    to: original.address,
    nonce: 0,
    value: "0",
    data: "0x",
    gasLimit: "21000",
    maxFeePerGas: "2000000000",
    maxPriorityFeePerGas: "1000000000",
  };
  const tx = Transaction.from(await sign(restored, request));
  assert.equal(tx.from, original.address);
  assert.equal(tx.chainId, 11155111n);
  await assert.rejects(sign(restored, { ...request, chainId: 1 }));
});

test("deployment requires explicit mode, null recipient and byte-aligned initcode", async () => {
  const wallet = Wallet.createRandom();
  const request = {
    type: 2,
    chainId: 11155111,
    to: null,
    nonce: 0,
    value: "0",
    data: "0x60006000f3",
    gasLimit: "100000",
    maxFeePerGas: "2",
    maxPriorityFeePerGas: "1",
  };
  const deploy = { deploy: true };
  const tx = Transaction.from(await sign(wallet, request, deploy));
  assert.equal(tx.from, wallet.address);
  assert.equal(tx.to, null);
  assert.equal(tx.data, request.data);
  await assert.rejects(sign(wallet, request));
  await assert.rejects(
    sign(wallet, { ...request, to: wallet.address }, deploy),
  );
  await assert.rejects(sign(wallet, { ...request, to: undefined }, deploy));
  for (const data of ["0x", "0xf", "bad"])
    await assert.rejects(sign(wallet, { ...request, data }, deploy));
  await assert.rejects(sign(wallet, { ...request, chainId: 1 }, deploy));
});

test("only the designated Owner signs Factory creation for the configured token Owner", async () => {
  const { readFileSync } = await import("node:fs");
  const { Interface, ZeroAddress } = await import("ethers");
  const artifact = JSON.parse(
    readFileSync(
      new URL(
        "../../contracts/node_modules/@erc3643org/erc-3643/artifacts/contracts/factory/ITREXFactory.sol/ITREXFactory.json",
        import.meta.url,
      ),
    ),
  );
  const iface = new Interface(artifact.abi);
  const owner = Wallet.createRandom(),
    other = Wallet.createRandom();
  const data = (address) =>
    iface.encodeFunctionData("deployTREXSuite", [
      "sample",
      [address, "Sample", "S", 0, ZeroAddress, ZeroAddress, [], [], [], []],
      [[], [], []],
    ]);
  const tx = {
    type: 2,
    chainId: 11155111,
    to: other.address,
    data: data(owner.address),
    nonce: 0,
    value: "0",
    gasLimit: "100000",
    maxFeePerGas: "2",
    maxPriorityFeePerGas: "1",
  };
  const options = { role: "owner", owner: owner.address };
  assert.equal(
    Transaction.from(await sign(owner, tx, options)).from,
    owner.address,
  );
  await assert.rejects(sign(other, tx, options), /address mismatch/);
  await assert.rejects(
    sign(other, tx, { role: "operator", owner: owner.address }),
    /deployTREXSuite/,
  );
  await assert.rejects(
    sign(owner, { ...tx, data: data(other.address) }, options),
    /tokenDetails.owner/,
  );
});

test("owner query accepts a matching ABI result and rejects a different Owner", async () => {
  const { spawnSync } = await import("node:child_process");
  const expected = Wallet.createRandom().address,
    token = Wallet.createRandom().address;
  for (const match of [true, false]) {
    const actual = match ? expected : token;
    const stub = `globalThis.fetch=async(url,options)=>{
      const {method,id,params}=JSON.parse(options.body);
      const results={eth_chainId:"0xaa36a7",eth_blockNumber:"0x1",eth_getBlockByNumber:{number:"0x1",hash:"0x"+"1".repeat(64)},eth_call:"0x"+"0".repeat(24)+"${actual.slice(2)}"};
      if(method==="eth_call" && (params[0].to!=="${token}" || params[0].data!=="0x8da5cb5b" || params[1]!=="0x1"))throw Error();
      return {ok:true,json:async()=>({jsonrpc:"2.0",id,result:results[method]})};
    };`;
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        "data:text/javascript," + encodeURIComponent(stub),
        "scripts/sepolia-check.mjs",
        "--owner",
        token,
      ],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          BLOCKCHAIN_OWNER_ADDRESS: expected,
          BLOCKCHAIN_CHAIN_ID: "11155111",
          BLOCKCHAIN_RPC_URL: "https://eth-sepolia.g.alchemy.com/v2/test",
        },
      },
    );
    assert.equal(result.status, match ? 0 : 1);
    assert.match(
      match ? result.stdout : result.stderr,
      match ? /owner-verified/ : /differs/,
    );
  }
});
