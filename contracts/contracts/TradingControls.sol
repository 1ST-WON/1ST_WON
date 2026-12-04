// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.17;

import {IToken} from "@erc3643org/erc-3643/contracts/token/IToken.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {FinalRedemption} from "./FinalRedemption.sol";

/// @notice Applies approved transfer restrictions and reversible trading pauses to one security.
contract TradingControls {
  IToken public immutable token;
  address public immutable operator;
  FinalRedemption public immutable redemption;
  bool public suspended;
  mapping(bytes32 => bool) public processed;

  error Unauthorized();
  error InvalidOperation();

  event Restricted(
    bytes32 indexed workKey,
    address indexed wallet,
    uint8 action,
    uint256 amount
  );
  event TradingChanged(bytes32 indexed workKey, bool suspended);

  constructor(
    IToken securityToken,
    address tradingOperator,
    FinalRedemption finalRedemption
  ) {
    if (
      tradingOperator == address(0) ||
      tradingOperator == Ownable(address(securityToken)).owner() ||
      finalRedemption.token() != securityToken ||
      finalRedemption.operator() != tradingOperator
    ) revert Unauthorized();
    token = securityToken;
    operator = tradingOperator;
    redemption = finalRedemption;
  }

  /// @notice Freezes or releases the full address (0, 1) or a positive quantity (2, 3).
  function restrict(
    bytes32 workKey,
    address wallet,
    uint8 action,
    uint256 amount
  ) external {
    _consume(workKey);
    if (wallet == address(0) || action > 3 || (action < 2) != (amount == 0))
      revert InvalidOperation();
    emit Restricted(workKey, wallet, action, amount);
    if (action < 2) token.setAddressFrozen(wallet, action == 0);
    else if (action == 2) token.freezePartialTokens(wallet, amount);
    else token.unfreezePartialTokens(wallet, amount);
  }

  /// @notice Pauses regular trading on an issued security.
  function suspendTrading(bytes32 workKey) external {
    _consume(workKey);
    if (suspended || redemption.transfersClosed() || token.totalSupply() == 0)
      revert InvalidOperation();
    suspended = true;
    emit TradingChanged(workKey, true);
    if (!token.paused()) token.pause();
  }

  /// @notice Reopens regular trading after a pause made by this contract.
  function resumeTrading(bytes32 workKey) external {
    _consume(workKey);
    if (
      !suspended ||
      redemption.transfersClosed() ||
      token.totalSupply() == 0 ||
      !token.paused()
    ) revert InvalidOperation();
    suspended = false;
    emit TradingChanged(workKey, false);
    token.unpause();
  }

  function _consume(bytes32 workKey) private {
    if (msg.sender != operator || msg.sender == Ownable(address(token)).owner())
      revert Unauthorized();
    if (workKey == bytes32(0) || processed[workKey]) revert InvalidOperation();
    processed[workKey] = true;
  }
}
