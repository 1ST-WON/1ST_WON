// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.17;

import {IssuanceFixture} from "./IssuanceFixture.t.sol";
import {FinalRedemption} from "./FinalRedemption.sol";
import {TradingControls} from "./TradingControls.sol";

/// @notice Verifies operator authority, work-key idempotency, and final close protection.
contract TradingControlsTest is IssuanceFixture {
  FinalRedemption private redemption;
  TradingControls private controls;

  function _prepare() private {
    redemption = new FinalRedemption(token, OPERATOR);
    controls = new TradingControls(token, OPERATOR, redemption);
    token.addAgent(address(redemption));
    token.addAgent(address(controls));
    for (uint256 i; i < wallets.length; ++i) _register(wallets[i], true);
    _approve(10000);
    _unpauseForIssuance();
    _issue(WORK);
  }

  /// @notice Executes each restriction mode and rejects duplicate work and unauthorized callers.
  function testRestrictAndReplay() public {
    _prepare();
    VM.expectRevert(TradingControls.Unauthorized.selector);
    controls.restrict(WORK, wallets[0], 0, 0);

    VM.prank(OPERATOR);
    controls.restrict(WORK, wallets[0], 0, 0);
    require(token.isFrozen(wallets[0]));
    VM.prank(OPERATOR);
    VM.expectRevert(TradingControls.InvalidOperation.selector);
    controls.restrict(WORK, wallets[0], 1, 0);

    VM.prank(OPERATOR);
    controls.restrict(bytes32(uint256(2)), wallets[0], 1, 0);
    require(!token.isFrozen(wallets[0]));
    VM.prank(OPERATOR);
    controls.restrict(bytes32(uint256(3)), wallets[0], 2, 7);
    require(token.getFrozenTokens(wallets[0]) == 7);
    VM.prank(OPERATOR);
    controls.restrict(bytes32(uint256(4)), wallets[0], 3, 7);
    require(token.getFrozenTokens(wallets[0]) == 0);
  }

  /// @notice Resumes a reversible pause and rejects resume after a final close.
  function testSuspendResumeAndFinalClose() public {
    _prepare();
    VM.prank(OPERATOR);
    controls.suspendTrading(WORK);
    require(token.paused() && controls.suspended());
    VM.prank(OPERATOR);
    controls.resumeTrading(bytes32(uint256(2)));
    require(!token.paused() && !controls.suspended());

    VM.prank(OPERATOR);
    controls.suspendTrading(bytes32(uint256(3)));
    VM.prank(OPERATOR);
    redemption.pauseTransfers();
    require(token.paused() && redemption.transfersClosed());
    VM.prank(OPERATOR);
    VM.expectRevert(TradingControls.InvalidOperation.selector);
    controls.resumeTrading(bytes32(uint256(4)));
    require(token.paused() && !controls.processed(bytes32(uint256(4))));
  }
}
