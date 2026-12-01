// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.17;

import {
  IssuanceFixture,
  InitialIssuance,
  Identity
} from "./IssuanceFixture.t.sol";

contract InitialIssuanceTest is IssuanceFixture {
  event AllocationIssued(
    bytes32 indexed workKey,
    bytes32 indexed allocationHash,
    uint256 total
  );

  /// @notice Checks batch balances, the issuance event and replay rejection.
  function testBatchIssuesExactlyOnce() public {
    for (uint256 i; i < wallets.length; ++i) _register(wallets[i], true);
    bytes32 digest = _approve(10000);
    _unpauseForIssuance();
    VM.expectEmit(true, true, false, true, address(issuance));
    emit AllocationIssued(WORK, digest, 10000);
    _issue(WORK);
    require(issuance.issuedWorkKey() == WORK && token.totalSupply() == 10000);
    for (uint256 i; i < wallets.length; ++i)
      require(token.balanceOf(wallets[i]) == 2500);
    VM.expectRevert(InitialIssuance.AlreadyIssued.selector);
    _issue(WORK);
    VM.expectRevert(InitialIssuance.AlreadyIssued.selector);
    _issue(bytes32(uint256(2)));
  }

  /// @notice Checks issuance to a single verified recipient.
  function testSingleRecipientMint() public {
    while (wallets.length > 1) {
      wallets.pop();
      amounts.pop();
    }
    _register(wallets[0], true);
    _approve(2500);
    _unpauseForIssuance();
    _issue(WORK);
    require(token.balanceOf(wallets[0]) == 2500 && token.totalSupply() == 2500);
  }

  /// @notice Rejects changes to approved totals, individual amounts or recipients.
  function testRejectsModifiedAllocation() public {
    _approve(10000);
    _unpauseForIssuance();
    amounts[0] = 2499;
    VM.expectRevert(InitialIssuance.InvalidAllocation.selector);
    _issue(WORK);
    amounts[1] = 2502;
    VM.expectRevert(InitialIssuance.InvalidAllocation.selector);
    _issue(WORK);
    amounts[1] = 2501;
    VM.expectRevert(InitialIssuance.InvalidAllocation.selector);
    _issue(WORK);
    amounts[0] = 2500;
    amounts[1] = 2500;
    wallets[3] = address(9999);
    VM.expectRevert(InitialIssuance.InvalidAllocation.selector);
    _issue(WORK);
  }

  /// @notice Checks caller roles, the Token Agent grant and paused state.
  function testRolesAndPause() public {
    VM.expectRevert(InitialIssuance.Unauthorized.selector);
    VM.prank(OPERATOR);
    issuance.approveAllocation(WORK, 10000);
    _approve(10000);
    VM.expectRevert(InitialIssuance.Unauthorized.selector);
    issuance.issue(WORK, wallets, amounts);
    VM.expectRevert(InitialIssuance.TokenPaused.selector);
    _issue(WORK);
    _unpauseForIssuance();
    token.removeAgent(address(issuance));
    VM.expectRevert(bytes("AgentRole: caller does not have the Agent role"));
    _issue(WORK);
  }

  /// @notice Checks approval, caller and agent permissions, and repeated unpause.
  function testUnpauseForIssuance() public {
    assert(token.paused());
    VM.expectRevert(InitialIssuance.InvalidAllocation.selector);
    _unpauseForIssuance();
    _approve(10000);
    VM.expectRevert(InitialIssuance.Unauthorized.selector);
    issuance.unpauseForIssuance();
    VM.prank(wallets[0]);
    VM.expectRevert(InitialIssuance.Unauthorized.selector);
    issuance.unpauseForIssuance();
    token.removeAgent(address(issuance));
    VM.expectRevert(bytes("AgentRole: caller does not have the Agent role"));
    _unpauseForIssuance();
    assert(token.paused());
    token.addAgent(address(issuance));

    _unpauseForIssuance();
    assert(!token.paused());
    assert(token.totalSupply() == 0 && issuance.issuedWorkKey() == bytes32(0));
    VM.expectRevert(bytes("Pausable: not paused"));
    _unpauseForIssuance();
  }

  /// @notice Checks atomic rollback and retry after identity verification.
  function testBatchRollbackAndRetry() public {
    for (uint256 i; i < 3; ++i) _register(wallets[i], true);
    _approve(10000);
    _unpauseForIssuance();
    VM.expectRevert(bytes("Identity is not verified."));
    _issue(WORK);
    Identity last = _register(wallets[3], false);
    VM.expectRevert(bytes("Identity is not verified."));
    _issue(WORK);
    require(issuance.issuedWorkKey() == bytes32(0) && token.totalSupply() == 0);
    for (uint256 i; i < wallets.length; ++i)
      require(token.balanceOf(wallets[i]) == 0);
    _claim(last);
    _issue(WORK);
    require(token.totalSupply() == 10000);
  }
}
