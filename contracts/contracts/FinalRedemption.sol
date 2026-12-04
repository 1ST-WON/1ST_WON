// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.17;

import {IToken} from "@erc3643org/erc-3643/contracts/token/IToken.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @notice Extinguishes the entire outstanding supply of one settled security.
contract FinalRedemption {
  IToken public immutable token;
  address public immutable operator;
  bytes32 public approvedHash;
  uint256 public approvedTotal;
  bytes32 public redeemedWorkKey;
  bool public transfersClosed;

  error Unauthorized();
  error InvalidStatement();
  error AlreadyRedeemed();
  error TransfersEnabled();
  error FrozenHolding();

  event RedemptionApproved(bytes32 indexed statementHash, uint256 total);
  event RedemptionCompleted(
    bytes32 indexed workKey,
    bytes32 indexed statementHash,
    uint256 total
  );

  constructor(IToken securityToken, address redemptionOperator) {
    if (
      redemptionOperator == address(0) ||
      redemptionOperator == Ownable(address(securityToken)).owner()
    ) revert Unauthorized();
    token = securityToken;
    operator = redemptionOperator;
  }

  /// @notice Stops regular token transfers before final redemption.
  function pauseTransfers() external {
    if (msg.sender != operator || msg.sender == Ownable(address(token)).owner())
      revert Unauthorized();
    transfersClosed = true;
    if (!token.paused()) token.pause();
  }

  /// @notice Records the Owner's final settlement approval.
  /// @param digest Hash of abi.encode(token, total, holders, amounts), with holders sorted by address.
  /// @param total Entire outstanding supply in whole units.
  function approveRedemption(bytes32 digest, uint256 total) external {
    if (msg.sender != Ownable(address(token)).owner() || msg.sender == operator)
      revert Unauthorized();
    if (redeemedWorkKey != bytes32(0)) revert AlreadyRedeemed();
    if (!token.paused()) revert TransfersEnabled();
    if (digest == bytes32(0) || total == 0 || total != token.totalSupply())
      revert InvalidStatement();
    approvedHash = digest;
    approvedTotal = total;
    emit RedemptionApproved(digest, total);
  }

  /// @notice Burns the approved holdings in one transaction after transfers have stopped.
  /// @param workKey Nonzero public identifier of the settlement job.
  /// @param holders Unique positive-balance holders in ascending address order.
  /// @param amounts Full balance approved for each holder.
  function redeem(
    bytes32 workKey,
    address[] calldata holders,
    uint256[] calldata amounts
  ) external {
    if (msg.sender != operator || msg.sender == Ownable(address(token)).owner())
      revert Unauthorized();
    if (redeemedWorkKey != bytes32(0)) revert AlreadyRedeemed();
    if (!token.paused()) revert TransfersEnabled();
    uint256 total = approvedTotal;
    if (
      workKey == bytes32(0) ||
      holders.length == 0 ||
      holders.length != amounts.length ||
      total == 0 ||
      total != token.totalSupply() ||
      keccak256(abi.encode(token, total, holders, amounts)) != approvedHash
    ) revert InvalidStatement();

    uint256 sum = 0;
    address previous = address(0);
    for (uint256 i; i < holders.length; ++i) {
      address holder = holders[i];
      // 전량 소각은 보유자마다 고정된 종목 토큰의 잔고와 동결 상태를 같은 거래에서 조회해야 한다.
      // slither-disable-next-line calls-loop
      uint256 balance = token.balanceOf(holder);
      if (holder <= previous || amounts[i] == 0 || balance != amounts[i])
        revert InvalidStatement();
      // slither-disable-next-line calls-loop
      if (token.isFrozen(holder) || token.getFrozenTokens(holder) != 0)
        revert FrozenHolding();
      sum += amounts[i];
      previous = holder;
    }
    if (sum != total) revert InvalidStatement();
    redeemedWorkKey = workKey;
    emit RedemptionCompleted(workKey, approvedHash, total);
    if (holders.length == 1) token.burn(holders[0], amounts[0]);
    else token.batchBurn(holders, amounts);
  }
}
