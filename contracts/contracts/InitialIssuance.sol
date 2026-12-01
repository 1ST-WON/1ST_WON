// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.17;

import {IToken} from "@erc3643org/erc-3643/contracts/token/IToken.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @notice Issues one Owner-approved allocation for a single factory token.
contract InitialIssuance {
  IToken public immutable token;
  address public immutable operator;
  bytes32 public allocationHash;
  uint256 public approvedTotal;
  bytes32 public issuedWorkKey;

  error Unauthorized();
  error InvalidAllocation();
  error AlreadyIssued();
  error TokenPaused();

  event AllocationApproved(bytes32 indexed allocationHash, uint256 total);
  event AllocationIssued(
    bytes32 indexed workKey,
    bytes32 indexed allocationHash,
    uint256 total
  );

  constructor(IToken securityToken, address issuanceOperator) {
    if (
      issuanceOperator == address(0) ||
      issuanceOperator == Ownable(address(securityToken)).owner()
    ) {
      revert Unauthorized();
    }
    token = securityToken;
    operator = issuanceOperator;
  }

  /// @notice Approves the hash of abi.encode(token, total, recipients, amounts).
  /// @dev The current token Owner may correct the approval until issuance succeeds.
  function approveAllocation(bytes32 digest, uint256 total) external {
    if (msg.sender != Ownable(address(token)).owner() || msg.sender == operator)
      revert Unauthorized();
    if (issuedWorkKey != bytes32(0)) revert AlreadyIssued();
    if (digest == bytes32(0) || total == 0) revert InvalidAllocation();
    allocationHash = digest;
    approvedTotal = total;
    emit AllocationApproved(digest, total);
  }

  /// @notice Unpauses the token after allocation approval and before first issuance.
  function unpauseForIssuance() external {
    _requirePendingIssuance();
    if (allocationHash == bytes32(0)) revert InvalidAllocation();
    token.unpause();
  }

  /// @notice Issues the approved allocation atomically; recipients must be in ascending address order.
  function issue(
    bytes32 workKey,
    address[] calldata recipients,
    uint256[] calldata amounts
  ) external {
    _requirePendingIssuance();
    if (token.paused()) revert TokenPaused();
    if (
      workKey == bytes32(0) ||
      recipients.length == 0 ||
      recipients.length != amounts.length
    ) {
      revert InvalidAllocation();
    }
    uint256 total = 0;
    address previous = address(0);
    for (uint256 i; i < recipients.length; ++i) {
      if (recipients[i] <= previous || amounts[i] == 0)
        revert InvalidAllocation();
      previous = recipients[i];
      total += amounts[i];
    }
    bytes32 digest = keccak256(abi.encode(token, total, recipients, amounts));
    if (total != approvedTotal || digest != allocationHash)
      revert InvalidAllocation();
    issuedWorkKey = workKey;
    emit AllocationIssued(workKey, digest, total);
    if (recipients.length == 1) {
      token.mint(recipients[0], amounts[0]);
    } else {
      token.batchMint(recipients, amounts);
    }
  }

  function _requirePendingIssuance() private view {
    if (msg.sender != operator || msg.sender == Ownable(address(token)).owner())
      revert Unauthorized();
    if (issuedWorkKey != bytes32(0) || token.totalSupply() != 0)
      revert AlreadyIssued();
  }
}
