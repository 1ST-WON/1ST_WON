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

interface TestVm {
  /// @notice Sets the caller for the next call.
  function prank(address sender) external;
  /// @notice Expects the next call to revert with the given reason.
  function expectRevert(bytes calldata reason) external;
  /// @notice Expects the next call to revert with the given selector.
  function expectRevert(bytes4 selector) external;
  /// @notice Derives the address of a local test signer.
  function addr(uint256 key) external returns (address);
  /// @notice Signs a test digest with a local test key.
  function sign(
    uint256 key,
    bytes32 digest
  ) external returns (uint8, bytes32, bytes32);
  /// @notice Checks the next matching event from the given emitter.
  function expectEmit(
    bool topic1,
    bool topic2,
    bool topic3,
    bool data,
    address emitter
  ) external;
}

contract InitialIssuanceTest {
  TestVm private constant VM = TestVm(
    address(uint160(uint256(keccak256("hevm cheat code"))))
  );
  address private constant OPERATOR = address(100);
  bytes32 private constant WORK = bytes32(uint256(1));
  uint256 private constant TEST_SIGNER = 123;
  Token private token;
  InitialIssuance private issuance;
  ClaimIssuer private issuer;
  address[] private wallets;
  uint256[] private amounts;

  event AllocationIssued(
    bytes32 indexed workKey,
    bytes32 indexed allocationHash,
    uint256 total
  );

  /// @notice Creates an independent factory token with a required identity claim.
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
    factory.deployTREXSuite("test", details, claims);
    token = Token(factory.getToken("test"));
    issuance = new InitialIssuance(token, OPERATOR);
    token.addAgent(address(issuance));
    VM.prank(address(issuance));
    token.unpause();
    for (uint256 i = 1; i <= 4; ++i) {
      wallets.push(address(uint160(i + 1000)));
      amounts.push(2500);
    }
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

  function _approve(uint256 total) private returns (bytes32 digest) {
    digest = keccak256(abi.encode(token, total, wallets, amounts));
    issuance.approveAllocation(digest, total);
  }

  function _issue(bytes32 key) private {
    VM.prank(OPERATOR);
    issuance.issue(key, wallets, amounts);
  }

  /// @notice Checks batch balances, the issuance event and replay rejection.
  function testBatchIssuesExactlyOnce() public {
    for (uint256 i; i < wallets.length; ++i) _register(wallets[i], true);
    bytes32 digest = _approve(10000);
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
    _issue(WORK);
    require(token.balanceOf(wallets[0]) == 2500 && token.totalSupply() == 2500);
  }

  /// @notice Rejects changes to approved totals, individual amounts or recipients.
  function testRejectsModifiedAllocation() public {
    _approve(10000);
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
    VM.prank(address(issuance));
    token.pause();
    VM.expectRevert(InitialIssuance.TokenPaused.selector);
    _issue(WORK);
    VM.prank(address(issuance));
    token.unpause();
    token.removeAgent(address(issuance));
    VM.expectRevert(bytes("AgentRole: caller does not have the Agent role"));
    _issue(WORK);
  }

  /// @notice Checks atomic rollback and retry after identity verification.
  function testBatchRollbackAndRetry() public {
    for (uint256 i; i < 3; ++i) _register(wallets[i], true);
    _approve(10000);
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
