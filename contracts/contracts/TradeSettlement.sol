// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.17;

import {IToken} from "@erc3643org/erc-3643/contracts/token/IToken.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @notice Settles trades for a single factory-issued security.
contract TradeSettlement {
  IToken public immutable token;
  address public immutable operator;

  mapping(bytes32 => bool) public settledWorkKeys;

  error Unauthorized();
  error InvalidSettlement();
  error AlreadySettled();
  error TokenPaused();
  error TransferFailed();

  /// @notice Records a successfully settled trade.
  /// @param workKey The public settlement work key.
  /// @param from The seller address.
  /// @param to The buyer address.
  /// @param amount The number of transferred security units.
  event TradeSettled(
    bytes32 indexed workKey,
    address indexed from,
    address indexed to,
    uint256 amount
  );

  constructor(IToken securityToken, address settlementOperator) {
    if (
      settlementOperator == address(0) ||
      settlementOperator == Ownable(address(securityToken)).owner()
    ) {
      revert Unauthorized();
    }

    token = securityToken;
    operator = settlementOperator;
  }

  /// @notice Settles a trade using the seller's approved allowance.
  /// @param workKey The public settlement work key.
  /// @param from The seller address.
  /// @param to The buyer address.
  /// @param amount The number of security units.
  function settle(
    bytes32 workKey,
    address from,
    address to,
    uint256 amount
  ) external {
    if (
      msg.sender != operator || msg.sender == Ownable(address(token)).owner()
    ) {
      revert Unauthorized();
    }

    if (
      workKey == bytes32(0) ||
      from == address(0) ||
      to == address(0) ||
      from == to ||
      amount == 0
    ) {
      revert InvalidSettlement();
    }

    if (settledWorkKeys[workKey]) {
      revert AlreadySettled();
    }

    if (token.paused()) {
      revert TokenPaused();
    }

    settledWorkKeys[workKey] = true;

    if (!token.transferFrom(from, to, amount)) {
      revert TransferFailed();
    }

    emit TradeSettled(workKey, from, to, amount);
  }
}
