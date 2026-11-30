import { getAddress, ZeroAddress } from "ethers";

export async function buildUnsignedTransaction(
  provider,
  senderAddress,
  request,
) {
  const network = await provider.getNetwork();

  if (network.chainId !== 11155111n) {
    throw new Error("Transaction requires the Sepolia network.");
  }

  const sender = getAddress(senderAddress);

  if (sender === ZeroAddress) {
    throw new Error("Invalid sender address.");
  }

  if (!request || !Object.hasOwn(request, "to")) {
    throw new Error("Transaction recipient is required.");
  }

  const to = request.to === null ? null : getAddress(request.to);

  if (to === ZeroAddress) {
    throw new Error("Invalid recipient address.");
  }

  const data = request.data;

  if (typeof data !== "string" || !/^0x(?:[0-9a-fA-F]{2})+$/.test(data)) {
    throw new Error("Invalid transaction data.");
  }

  if (to !== null && data.length < 10) {
    throw new Error("Invalid function call data.");
  }

  const nonce = await provider.getTransactionCount(sender, "pending");

  if (!Number.isSafeInteger(nonce) || nonce < 0) {
    throw new Error("Invalid transaction nonce.");
  }

  const feeData = await provider.getFeeData();

  const maxFeePerGas = feeData.maxFeePerGas;
  const maxPriorityFeePerGas = feeData.maxPriorityFeePerGas;

  if (
    typeof maxFeePerGas !== "bigint" ||
    typeof maxPriorityFeePerGas !== "bigint" ||
    maxFeePerGas <= 0n ||
    maxPriorityFeePerGas < 0n ||
    maxPriorityFeePerGas > maxFeePerGas
  ) {
    throw new Error("Invalid EIP-1559 fee data.");
  }

  const gasLimit = await provider.estimateGas({
    from: sender,
    to,
    data,
    value: 0n,
  });

  if (typeof gasLimit !== "bigint" || gasLimit <= 0n) {
    throw new Error("Invalid gas limit.");
  }

  return {
    chainId: "11155111",
    type: 2,
    to,
    data,
    nonce,
    gasLimit: gasLimit.toString(),
    maxFeePerGas: maxFeePerGas.toString(),
    maxPriorityFeePerGas: maxPriorityFeePerGas.toString(),
    value: "0",
  };
}
