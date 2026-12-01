// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.17;

import {IssuanceFixture} from "./IssuanceFixture.t.sol";
import {InitialIssuance} from "./InitialIssuance.sol";
import {FinalRedemption} from "./FinalRedemption.sol";
import {TradeSettlement} from "./TradeSettlement.sol";

interface BurnTestVm {
  /// @notice Makes an exact downstream call fail until the mock is cleared.
  function mockCallRevert(
    address target,
    bytes calldata callData,
    bytes calldata reason
  ) external;
  /// @notice Restores normal calls after failure injection.
  function clearMockedCalls() external;
}

contract FinalRedemptionTest is IssuanceFixture {
  FinalRedemption private redemption;
  TradeSettlement private settlement;
  bytes32 private constant FINAL_KEY = bytes32(uint256(75));
  event RedemptionCompleted(
    bytes32 indexed workKey,
    bytes32 indexed statementHash,
    uint256 total
  );
  event Transfer(address indexed from, address indexed to, uint256 value);

  function _prepare(bool single) private {
    if (single) {
      while (wallets.length > 1) {
        wallets.pop();
        amounts.pop();
      }
    }
    for (uint256 i; i < wallets.length; ++i) _register(wallets[i], true);
    _approve(wallets.length * 2500);
    _unpauseForIssuance();
    _issue(WORK);
    redemption = new FinalRedemption(token, OPERATOR);
    token.addAgent(address(redemption));
    settlement = new TradeSettlement(token, OPERATOR);
  }

  function _pause() private {
    VM.prank(OPERATOR);
    redemption.pauseTransfers();
  }

  function _move(
    bytes32 workKey,
    uint256 from,
    uint256 to,
    uint256 quantity
  ) private {
    VM.prank(wallets[from]);
    require(token.approve(address(settlement), quantity));
    VM.prank(OPERATOR);
    settlement.settle(workKey, wallets[from], wallets[to], quantity);
    amounts[from] -= quantity;
    amounts[to] += quantity;
  }

  function _approveFinal() private returns (bytes32 digest) {
    uint256 total = token.totalSupply();
    digest = keccak256(abi.encode(token, total, wallets, amounts));
    redemption.approveRedemption(digest, total);
  }

  function _redeem(bytes32 key) private {
    VM.prank(OPERATOR);
    redemption.redeem(key, wallets, amounts);
  }

  function _expectComplete() private {
    uint256 total = token.totalSupply();
    _pause();
    bytes32 digest = _approveFinal();
    VM.expectEmit(true, true, false, true, address(redemption));
    emit RedemptionCompleted(FINAL_KEY, digest, total);
    for (uint256 i; i < wallets.length; ++i) {
      VM.expectEmit(true, true, false, true, address(token));
      emit Transfer(wallets[i], address(0), amounts[i]);
    }
    _redeem(FINAL_KEY);
    require(
      token.totalSupply() == 0 && redemption.redeemedWorkKey() == FINAL_KEY
    );
    for (uint256 i; i < wallets.length; ++i)
      require(token.balanceOf(wallets[i]) == 0);
  }

  /// @notice Verifies burn, final balances and rejection of both replay paths.
  function testSingleBurnAndReplay() public {
    _prepare(true);
    _expectComplete();
    VM.expectRevert(InitialIssuance.AlreadyIssued.selector);
    _unpauseForIssuance();
    assert(token.paused());
    VM.expectRevert(FinalRedemption.AlreadyRedeemed.selector);
    _redeem(FINAL_KEY);
    VM.expectRevert(FinalRedemption.AlreadyRedeemed.selector);
    _redeem(bytes32(uint256(76)));
  }

  /// @notice Redeems the ledger after the representative three-unit transfer.
  function testBatchAfterTransfer() public {
    _prepare(false);
    _move(bytes32(uint256(1)), 0, 1, 3);
    _expectComplete();
  }

  /// @notice Redeems the reconciled multi-investor settlement balances.
  function testMultilateralSettlement() public {
    _prepare(false);
    bytes32 first = bytes32(uint256(1));
    _move(first, 0, 1, 150);
    _move(bytes32(uint256(2)), 0, 2, 100);
    _move(bytes32(uint256(3)), 3, 2, 50);
    VM.prank(OPERATOR);
    VM.expectRevert(TradeSettlement.AlreadySettled.selector);
    settlement.settle(first, wallets[0], wallets[1], 150);
    _expectComplete();
  }

  /// @notice Requires the operator and Token Agent permissions to stop transfers.
  function testPauseTransfersPermissions() public {
    _prepare(false);
    VM.expectRevert(FinalRedemption.Unauthorized.selector);
    redemption.pauseTransfers();
    VM.prank(wallets[0]);
    VM.expectRevert(FinalRedemption.Unauthorized.selector);
    redemption.pauseTransfers();
    token.removeAgent(address(redemption));
    VM.expectRevert(bytes("AgentRole: caller does not have the Agent role"));
    _pause();
    require(!token.paused());
    token.addAgent(address(redemption));
    _pause();
    require(token.paused());

    VM.prank(wallets[0]);
    require(token.approve(address(settlement), 3));
    bytes32 workKey = bytes32(uint256(1));
    VM.prank(OPERATOR);
    VM.expectRevert(TradeSettlement.TokenPaused.selector);
    settlement.settle(workKey, wallets[0], wallets[1], 3);
    require(!settlement.settledWorkKeys(workKey));
    require(
      token.balanceOf(wallets[0]) == 2500 && token.balanceOf(wallets[1]) == 2500
    );
  }

  /// @notice Rejects unauthorized roles, missing agent permission and active transfers.
  function testPermissionsAndPause() public {
    _prepare(true);
    VM.expectRevert(FinalRedemption.TransfersEnabled.selector);
    redemption.approveRedemption(WORK, 2500);
    _pause();
    VM.prank(OPERATOR);
    VM.expectRevert(FinalRedemption.Unauthorized.selector);
    redemption.approveRedemption(WORK, 2500);
    _approveFinal();
    VM.expectRevert(FinalRedemption.Unauthorized.selector);
    redemption.redeem(FINAL_KEY, wallets, amounts);
    token.removeAgent(address(redemption));
    VM.expectRevert(bytes("AgentRole: caller does not have the Agent role"));
    _redeem(FINAL_KEY);
    VM.prank(address(issuance));
    token.unpause();
    VM.expectRevert(FinalRedemption.TransfersEnabled.selector);
    _redeem(FINAL_KEY);
  }

  /// @notice Detects a digest mismatch, stale balances, duplicate holders and omissions.
  function testInvalidStatements() public {
    _prepare(false);
    _pause();
    _approveFinal();
    amounts[3] += 1;
    VM.expectRevert(FinalRedemption.InvalidStatement.selector);
    _redeem(FINAL_KEY);
    amounts[2] -= 1;
    _approveFinal();
    VM.expectRevert(FinalRedemption.InvalidStatement.selector);
    _redeem(FINAL_KEY);
    amounts[2] += 1;
    _approveFinal();
    VM.expectRevert(FinalRedemption.InvalidStatement.selector);
    _redeem(FINAL_KEY);
    amounts[3] -= 1;
    wallets[3] = wallets[2];
    _approveFinal();
    VM.expectRevert(FinalRedemption.InvalidStatement.selector);
    _redeem(FINAL_KEY);
    wallets.pop();
    amounts.pop();
    _approveFinal();
    VM.expectRevert(FinalRedemption.InvalidStatement.selector);
    _redeem(FINAL_KEY);
  }

  /// @notice Holds the whole settlement until both forms of freeze are explicitly cleared.
  function testFrozenHoldingAndRetry() public {
    _prepare(false);
    _pause();
    _approveFinal();
    address last = wallets[3];
    VM.prank(address(issuance));
    token.freezePartialTokens(last, 1);
    VM.expectRevert(FinalRedemption.FrozenHolding.selector);
    _redeem(FINAL_KEY);
    require(token.getFrozenTokens(last) == 1);
    VM.prank(address(issuance));
    token.unfreezePartialTokens(last, 1);
    VM.prank(address(issuance));
    token.setAddressFrozen(last, true);
    VM.expectRevert(FinalRedemption.FrozenHolding.selector);
    _redeem(FINAL_KEY);
    require(
      redemption.redeemedWorkKey() == bytes32(0) && token.totalSupply() == 10000
    );
    VM.prank(address(issuance));
    token.setAddressFrozen(last, false);
    _redeem(FINAL_KEY);
    require(token.totalSupply() == 0);
  }

  /// @notice Verifies rollback when the official token's final downstream burn callback fails.
  function testLastBurnFailureRollsBackAndRetries() public {
    _prepare(false);
    _pause();
    _approveFinal();
    BurnTestVm fault = BurnTestVm(address(VM));
    bytes memory reason = abi.encodeWithSignature(
      "Error(string)",
      "test callback failure"
    );
    fault.mockCallRevert(
      address(token.compliance()),
      abi.encodeWithSignature(
        "destroyed(address,uint256)",
        wallets[3],
        amounts[3]
      ),
      reason
    );
    VM.expectRevert(bytes("test callback failure"));
    _redeem(FINAL_KEY);
    require(
      redemption.redeemedWorkKey() == bytes32(0) && token.totalSupply() == 10000
    );
    for (uint256 i; i < wallets.length; ++i)
      require(token.balanceOf(wallets[i]) == amounts[i]);
    fault.clearMockedCalls();
    _redeem(FINAL_KEY);
    require(token.totalSupply() == 0);
  }
}
