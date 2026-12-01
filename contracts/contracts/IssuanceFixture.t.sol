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

abstract contract IssuanceFixture {
  TestVm internal constant VM = TestVm(
    address(uint160(uint256(keccak256("hevm cheat code"))))
  );
  address internal constant OPERATOR = address(100);
  bytes32 internal constant WORK = bytes32(uint256(1));
  uint256 internal constant TEST_SIGNER = 123;
  Token internal token;
  InitialIssuance internal issuance;
  ClaimIssuer internal issuer;
  address[] internal wallets;
  uint256[] internal amounts;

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
    for (uint256 i = 1; i <= 4; ++i) {
      wallets.push(address(uint160(i + 1000)));
      amounts.push(2500);
    }
  }

  function _claim(Identity identity) internal {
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
  ) internal returns (Identity identity) {
    identity = new Identity(address(this), false);
    if (qualified) _claim(identity);
    IIdentityRegistry registry = token.identityRegistry();
    VM.prank(OPERATOR);
    registry.registerIdentity(wallet, identity, 0);
  }

  function _approve(uint256 total) internal returns (bytes32 digest) {
    digest = keccak256(abi.encode(token, total, wallets, amounts));
    issuance.approveAllocation(digest, total);
  }

  function _unpauseForIssuance() internal {
    VM.prank(OPERATOR);
    issuance.unpauseForIssuance();
  }

  function _issue(bytes32 key) internal {
    VM.prank(OPERATOR);
    issuance.issue(key, wallets, amounts);
  }
}
