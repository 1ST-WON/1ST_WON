// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.17;

import {
  Token,
  ClaimIssuer,
  Identity,
  TREXFactory,
  TREXImplementationAuthority,
  ClaimTopicsRegistry,
  IdentityRegistry,
  IdentityRegistryStorage,
  TrustedIssuersRegistry,
  ModularCompliance
} from "./ReferenceImports.sol";

import {ITREXImplementationAuthority} from "@erc3643org/erc-3643/contracts/proxy/authority/ITREXImplementationAuthority.sol";
import {ITREXFactory} from "@erc3643org/erc-3643/contracts/factory/ITREXFactory.sol";
import {IIdentityRegistry} from "@erc3643org/erc-3643/contracts/registry/interface/IIdentityRegistry.sol";
import {InitialIssuance} from "./InitialIssuance.sol";
import {TestVm} from "./IssuanceFixture.t.sol";
import {TradeSettlement} from "./TradeSettlement.sol";

interface ITradeTestVm is TestVm {
  /// @notice Expects the next call to revert.
  function expectRevert() external;
}

/// @notice Tests approved trade settlement against a factory-issued security.
contract TradeSettlementTest {
  ITradeTestVm private constant VM = ITradeTestVm(
    address(uint160(uint256(keccak256("hevm cheat code"))))
  );

  address private constant OPERATOR = address(100);
  address private constant A = address(1001);
  address private constant B = address(1002);
  address private constant C = address(1003);
  address private constant D = address(1004);
  address private constant X = address(9999);

  bytes32 private constant ISSUE_WORK = bytes32(uint256(1));
  bytes32 private constant T1 = bytes32(uint256(2));
  bytes32 private constant T2 = bytes32(uint256(3));
  bytes32 private constant T3 = bytes32(uint256(4));

  uint256 private constant TEST_SIGNER = 123;
  uint256 private constant INITIAL_BALANCE = 2500;
  uint256 private constant TOTAL_SUPPLY = 10000;

  Token private token;
  InitialIssuance private issuance;
  TradeSettlement private settlement;
  ClaimIssuer private issuer;

  event Transfer(address indexed from, address indexed to, uint256 value);

  event TradeSettled(
    bytes32 indexed workKey,
    address indexed from,
    address indexed to,
    uint256 amount
  );

  /// @notice Creates and issues a security through the official factory.
  function setUp() public {
    TREXImplementationAuthority authority = new TREXImplementationAuthority(
      true,
      address(0),
      address(0)
    );

    authority.addAndUseTREXVersion(
      ITREXImplementationAuthority.Version(4, 1, 3),
      ITREXImplementationAuthority.TREXContracts(
        address(new Token()),
        address(new ClaimTopicsRegistry()),
        address(new IdentityRegistry()),
        address(new IdentityRegistryStorage()),
        address(new TrustedIssuersRegistry()),
        address(new ModularCompliance())
      )
    );

    TREXFactory factory = new TREXFactory(address(authority), address(this));

    issuer = new ClaimIssuer(address(this));
    issuer.addKey(keccak256(abi.encode(VM.addr(TEST_SIGNER))), 3, 1);

    ITREXFactory.TokenDetails memory details;
    details.owner = address(this);
    details.name = "Test Security";
    details.symbol = "TEST";
    details.decimals = 0;
    details.ONCHAINID = address(new Identity(address(this), false));

    details.irAgents = new address[](1);
    details.irAgents[0] = OPERATOR;

    ITREXFactory.ClaimDetails memory claims;
    claims.claimTopics = new uint256[](1);
    claims.claimTopics[0] = 1;
    claims.issuers = new address[](1);
    claims.issuers[0] = address(issuer);
    claims.issuerClaims = new uint256[][](1);
    claims.issuerClaims[0] = claims.claimTopics;

    factory.deployTREXSuite("settlement-test", details, claims);

    token = Token(factory.getToken("settlement-test"));

    issuance = new InitialIssuance(token, OPERATOR);
    token.addAgent(address(issuance));

    _register(A, true);
    _register(B, true);
    _register(C, true);
    _register(D, true);

    _issueInitialAllocation();

    settlement = new TradeSettlement(token, OPERATOR);
  }

  function _claim(Identity identity) private {
    bytes32 digest = keccak256(abi.encode(identity, uint256(1), bytes("")));

    (uint8 v, bytes32 r, bytes32 s) = VM.sign(
      TEST_SIGNER,
      keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", digest))
    );

    identity.addClaim(1, 1, address(issuer), abi.encodePacked(r, s, v), "", "");
  }

  function _register(
    address wallet,
    bool qualified
  ) private returns (Identity identity) {
    identity = new Identity(address(this), false);

    if (qualified) _claim(identity);

    IIdentityRegistry registry = token.identityRegistry();

    VM.prank(OPERATOR);
    registry.registerIdentity(wallet, identity, 0);
  }

  function _issueInitialAllocation() private {
    address[] memory recipients = new address[](4);
    recipients[0] = A;
    recipients[1] = B;
    recipients[2] = C;
    recipients[3] = D;

    uint256[] memory amounts = new uint256[](4);

    for (uint256 i; i < amounts.length; ++i) {
      amounts[i] = INITIAL_BALANCE;
    }

    bytes32 digest = keccak256(
      abi.encode(token, TOTAL_SUPPLY, recipients, amounts)
    );

    issuance.approveAllocation(digest, TOTAL_SUPPLY);

    VM.prank(OPERATOR);
    issuance.unpauseForIssuance();
    VM.prank(OPERATOR);
    issuance.issue(ISSUE_WORK, recipients, amounts);
  }

  function _approve(address seller, uint256 amount) private {
    VM.prank(seller);
    token.approve(address(settlement), amount);
  }

  function _settle(
    bytes32 workKey,
    address from,
    address to,
    uint256 amount
  ) private {
    VM.prank(OPERATOR);
    settlement.settle(workKey, from, to, amount);
  }

  function _assertBalances(
    uint256 balanceA,
    uint256 balanceB,
    uint256 balanceC,
    uint256 balanceD
  ) private view {
    require(token.balanceOf(A) == balanceA, "A balance mismatch");
    require(token.balanceOf(B) == balanceB, "B balance mismatch");
    require(token.balanceOf(C) == balanceC, "C balance mismatch");
    require(token.balanceOf(D) == balanceD, "D balance mismatch");
    require(token.totalSupply() == TOTAL_SUPPLY, "Supply mismatch");
  }

  function _rejectTransfer(
    bytes32 workKey,
    address from,
    address to,
    uint256 amount
  ) private {
    uint256 fromBefore = token.balanceOf(from);
    uint256 toBefore = token.balanceOf(to);
    uint256 allowanceBefore = token.allowance(from, address(settlement));

    VM.expectRevert();
    _settle(workKey, from, to, amount);

    require(token.balanceOf(from) == fromBefore, "Seller changed");
    require(token.balanceOf(to) == toBefore, "Buyer changed");
    require(token.totalSupply() == TOTAL_SUPPLY, "Supply changed");
    require(
      token.allowance(from, address(settlement)) == allowanceBefore,
      "Allowance changed"
    );
    require(!settlement.settledWorkKeys(workKey), "Failed work key consumed");
  }

  /// @notice Checks the configured token and initial allocation.
  function testInitialConfiguration() public view {
    // given
    // when
    // then
    require(address(settlement.token()) == address(token));
    require(settlement.operator() == OPERATOR);
    require(token.decimals() == 0);
    _assertBalances(2500, 2500, 2500, 2500);
  }

  /// @notice Checks that approval does not move securities.
  function testApprovalDoesNotTransfer() public {
    // given
    // when
    _approve(A, 3);

    // then
    require(token.allowance(A, address(settlement)) == 3);
    _assertBalances(2500, 2500, 2500, 2500);
  }

  /// @notice Checks settlement balances and allowance consumption.
  function testSettlesThreeUnits() public {
    // given
    _approve(A, 3);

    // when
    _settle(T1, A, B, 3);

    // then
    _assertBalances(2497, 2503, 2500, 2500);
    require(token.allowance(A, address(settlement)) == 0);
    require(settlement.settledWorkKeys(T1));
  }

  /// @notice Checks the official Token transfer event.
  function testEmitsTransferEvent() public {
    // given
    _approve(A, 3);

    // when
    VM.expectEmit(true, true, false, true, address(token));
    emit Transfer(A, B, 3);
    _settle(T1, A, B, 3);

    // then
    _assertBalances(2497, 2503, 2500, 2500);
  }

  /// @notice Checks the settlement event.
  function testEmitsTradeSettledEvent() public {
    // given
    _approve(A, 3);

    // when
    VM.expectEmit(true, true, true, true, address(settlement));
    emit TradeSettled(T1, A, B, 3);
    _settle(T1, A, B, 3);

    // then
    require(settlement.settledWorkKeys(T1));
  }

  /// @notice Rejects zero amounts, empty keys and invalid addresses.
  function testRejectsInvalidInputs() public {
    // given
    _approve(A, 3);

    // when
    VM.expectRevert(TradeSettlement.InvalidSettlement.selector);
    _settle(T1, A, B, 0);

    VM.expectRevert(TradeSettlement.InvalidSettlement.selector);
    _settle(bytes32(0), A, B, 3);

    VM.expectRevert(TradeSettlement.InvalidSettlement.selector);
    _settle(T1, address(0), B, 3);

    VM.expectRevert(TradeSettlement.InvalidSettlement.selector);
    _settle(T1, A, address(0), 3);

    VM.expectRevert(TradeSettlement.InvalidSettlement.selector);
    _settle(T1, A, A, 3);

    // then
    _assertBalances(2500, 2500, 2500, 2500);
    require(token.allowance(A, address(settlement)) == 3);
    require(!settlement.settledWorkKeys(T1));
    require(!settlement.settledWorkKeys(bytes32(0)));
  }

  /// @notice Rejects transfers exceeding the seller balance.
  function testRejectsInsufficientBalance() public {
    // given
    _approve(A, 2501);

    // when
    _rejectTransfer(T1, A, B, 2501);

    // then
    _assertBalances(2500, 2500, 2500, 2500);
  }

  /// @notice Rejects transfers exceeding the approved allowance.
  function testRejectsInsufficientAllowance() public {
    // given
    _approve(A, 2);

    // when
    _rejectTransfer(T1, A, B, 3);

    // then
    require(token.allowance(A, address(settlement)) == 2);
  }

  /// @notice Rejects transfers without seller approval.
  function testRejectsMissingAllowance() public {
    // given
    // when
    _rejectTransfer(T1, A, B, 3);

    // then
    require(token.allowance(A, address(settlement)) == 0);
  }

  /// @notice Rejects transfers to an unregistered recipient.
  function testRejectsUnregisteredRecipient() public {
    // given
    _approve(A, 3);

    // when
    _rejectTransfer(T1, A, X, 3);

    // then
    require(token.balanceOf(X) == 0);
  }

  /// @notice Rejects a registered recipient without the required claim.
  function testRejectsRecipientWithoutClaim() public {
    // given
    _register(X, false);
    _approve(A, 3);

    // when
    _rejectTransfer(T1, A, X, 3);

    // then
    require(token.balanceOf(X) == 0);
  }

  /// @notice Rejects transfers exceeding the unfrozen balance.
  function testRejectsFrozenAmount() public {
    // given
    VM.prank(address(issuance));
    token.freezePartialTokens(A, 2498);
    _approve(A, 3);

    // when
    _rejectTransfer(T1, A, B, 3);

    // then
    require(token.getFrozenTokens(A) == 2498);
  }

  /// @notice Rejects transfers from a frozen seller.
  function testRejectsFrozenSeller() public {
    // given
    VM.prank(address(issuance));
    token.setAddressFrozen(A, true);
    _approve(A, 3);

    // when
    _rejectTransfer(T1, A, B, 3);

    // then
    require(token.isFrozen(A));
  }

  /// @notice Rejects transfers to a frozen buyer.
  function testRejectsFrozenBuyer() public {
    // given
    VM.prank(address(issuance));
    token.setAddressFrozen(B, true);
    _approve(A, 3);

    // when
    _rejectTransfer(T1, A, B, 3);

    // then
    require(token.isFrozen(B));
  }

  /// @notice Rejects settlement while the token is paused.
  function testRejectsPausedToken() public {
    // given
    _approve(A, 3);
    VM.prank(address(issuance));
    token.pause();

    // when
    VM.expectRevert(TradeSettlement.TokenPaused.selector);
    _settle(T1, A, B, 3);

    // then
    _assertBalances(2500, 2500, 2500, 2500);
    require(!settlement.settledWorkKeys(T1));
    require(token.allowance(A, address(settlement)) == 3);
  }

  /// @notice Rejects settlement from unauthorized accounts.
  function testRejectsUnauthorizedCaller() public {
    // given
    _approve(A, 3);

    // when
    VM.expectRevert(TradeSettlement.Unauthorized.selector);
    settlement.settle(T1, A, B, 3);

    VM.expectRevert(TradeSettlement.Unauthorized.selector);
    VM.prank(A);
    settlement.settle(T1, A, B, 3);

    // then
    _assertBalances(2500, 2500, 2500, 2500);
    require(!settlement.settledWorkKeys(T1));
    require(token.allowance(A, address(settlement)) == 3);
  }

  /// @notice Rejects invalid operator configurations.
  function testRejectsInvalidOperator() public {
    // given
    // when
    VM.expectRevert(TradeSettlement.Unauthorized.selector);
    new TradeSettlement(token, address(0));

    VM.expectRevert(TradeSettlement.Unauthorized.selector);
    new TradeSettlement(token, address(this));

    // then
    require(settlement.operator() == OPERATOR);
  }

  /// @notice Checks the separation of token and registry permissions.
  function testRoleSeparation() public view {
    // given
    // when
    // then
    require(token.owner() == address(this));
    require(token.owner() != OPERATOR);
    require(!token.isAgent(OPERATOR));
    require(token.isAgent(address(issuance)));
    require(!token.isAgent(address(settlement)));
    require(
      IdentityRegistry(address(token.identityRegistry())).isAgent(OPERATOR)
    );
  }

  /// @notice Rejects direct privileged token calls by the operator.
  function testRejectsOperatorPrivilegedCalls() public {
    // given
    // when
    VM.expectRevert();
    VM.prank(OPERATOR);
    token.mint(A, 3);

    VM.expectRevert();
    VM.prank(OPERATOR);
    token.burn(A, 3);

    VM.expectRevert();
    VM.prank(OPERATOR);
    token.forcedTransfer(A, B, 3);

    VM.expectRevert();
    VM.prank(OPERATOR);
    token.addAgent(OPERATOR);

    // then
    _assertBalances(2500, 2500, 2500, 2500);
    require(!token.isAgent(OPERATOR));
  }

  /// @notice Rejects repeated keys even if the payload is changed.
  function testRejectsDuplicateWorkKey() public {
    // given
    _approve(A, 500);
    _settle(T1, A, B, 100);

    // when
    VM.expectRevert(TradeSettlement.AlreadySettled.selector);
    _settle(T1, A, B, 100);

    VM.expectRevert(TradeSettlement.AlreadySettled.selector);
    _settle(T1, A, B, 150);

    VM.expectRevert(TradeSettlement.AlreadySettled.selector);
    _settle(T1, A, C, 100);

    // then
    _assertBalances(2400, 2600, 2500, 2500);
    require(token.allowance(A, address(settlement)) == 400);
    require(settlement.settledWorkKeys(T1));
  }

  /// @notice Allows a failed work key to be retried after approval.
  function testRetriesFailedWorkKey() public {
    // given
    _approve(A, 2);
    _rejectTransfer(T1, A, B, 3);

    // when
    _approve(A, 3);
    _settle(T1, A, B, 3);

    // then
    _assertBalances(2497, 2503, 2500, 2500);
    require(settlement.settledWorkKeys(T1));
    require(token.allowance(A, address(settlement)) == 0);
  }

  /// @notice Settles partial fills using distinct work keys.
  function testPartialFills() public {
    // given
    _approve(A, 500);

    // when
    _settle(T1, A, B, 100);

    _assertBalances(2400, 2600, 2500, 2500);
    require(token.allowance(A, address(settlement)) == 400);

    _settle(T2, A, C, 150);

    // then
    _assertBalances(2250, 2600, 2650, 2500);
    require(token.allowance(A, address(settlement)) == 250);
    require(settlement.settledWorkKeys(T1));
    require(settlement.settledWorkKeys(T2));
  }

  /// @notice Checks transfers across multiple sellers and buyers.
  function testMultipleSellersAndBuyers() public {
    // given
    _approve(A, 500);
    _approve(D, 50);

    // when
    _settle(T1, A, B, 100);
    _settle(T2, A, C, 150);
    _settle(T3, D, B, 50);

    // then
    _assertBalances(2250, 2650, 2650, 2450);

    require(settlement.settledWorkKeys(T1));
    require(settlement.settledWorkKeys(T2));
    require(settlement.settledWorkKeys(T3));

    require(token.allowance(A, address(settlement)) == 250);
    require(token.allowance(D, address(settlement)) == 0);
  }
}
