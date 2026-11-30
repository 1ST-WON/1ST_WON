// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.17;

import {TREXFixture} from "./TREXFixture.sol";
import {ITREXFactory} from "@erc3643org/erc-3643/contracts/factory/ITREXFactory.sol";
import {Token} from "@erc3643org/erc-3643/contracts/token/Token.sol";
import {IdentityRegistry} from "@erc3643org/erc-3643/contracts/registry/implementation/IdentityRegistry.sol";
import {ITrustedIssuersRegistry} from "@erc3643org/erc-3643/contracts/registry/interface/ITrustedIssuersRegistry.sol";
import {IClaimIssuer} from "@onchain-id/solidity/contracts/interface/IClaimIssuer.sol";
import {ModularCompliance} from "@erc3643org/erc-3643/contracts/compliance/modular/ModularCompliance.sol";
import {TokenCreationOperator} from "./TokenCreationOperator.sol";
import {InitialIssuance} from "./InitialIssuance.sol";

/// @title Token Creation Tests
/// @author 1ST_WON
/// @notice Verifies ERC-3643 token creation and initial configuration.
contract TokenCreationTest is TREXFixture {
  address internal operatorAddress;
  /// @notice Checks the initial factory configuration.
  function testFactoryInitialization() public {
    // given
    _deployFixture();

    // then
    require(
      trexFactory.getImplementationAuthority() == address(trexAuthority),
      "authority mismatch"
    );

    require(
      trexFactory.getIdFactory() == address(idFactory),
      "id factory mismatch"
    );

    require(
      idFactory.isTokenFactory(address(trexFactory)),
      "factory not registered"
    );
  }

  /// @notice Checks token creation and initial token configuration.
  function testOwnerCanCreateToken() public {
    // given
    _deployFixture();

    // when
    Token token = _createToken("WATTON-001");

    // then
    require(address(token) != address(0), "zero token address");
    require(address(token).code.length > 0, "token not deployed");

    require(
      keccak256(bytes(token.name())) == keccak256(bytes("WattON Biz 1.0")),
      "name mismatch"
    );

    require(
      keccak256(bytes(token.symbol())) == keccak256(bytes("WATT")),
      "symbol mismatch"
    );

    require(token.decimals() == 0, "decimals mismatch");
    require(token.totalSupply() == 0, "initial supply not zero");
    require(token.owner() == ownerAddress, "owner mismatch");

    require(token.onchainID() != address(0), "identity not created");

    require(
      token.onchainID() == idFactory.getIdentity(address(token)),
      "identity mismatch"
    );
  }

  /// @notice Checks that different salts create independent tokens.
  function testDifferentSaltsCreateIndependentTokens() public {
    // given
    _deployFixture();

    // when
    Token firstToken = _createToken("WATTON-001");
    Token secondToken = _createToken("WATTON-002");

    // then
    require(
      address(firstToken) != address(secondToken),
      "duplicate token address"
    );

    require(
      address(firstToken.identityRegistry()) !=
        address(secondToken.identityRegistry()),
      "registry shared unexpectedly"
    );

    require(
      firstToken.onchainID() != secondToken.onchainID(),
      "duplicate token identity"
    );

    require(
      firstToken.totalSupply() == 0 && secondToken.totalSupply() == 0,
      "initial supply not zero"
    );

    require(
      trexFactory.getToken("WATTON-001") == address(firstToken),
      "first token mismatch"
    );

    require(
      trexFactory.getToken("WATTON-002") == address(secondToken),
      "second token mismatch"
    );
  }

  /// @notice Checks that a duplicate salt is rejected.
  function testDuplicateSaltRejected() public {
    // given
    _deployFixture();
    Token originalToken = _createToken("WATTON-001");

    // when
    try this.createTokenForTest("WATTON-001") returns (Token) {
      revert("duplicate salt accepted");
    } catch Error(string memory reason) {
      // then
      require(
        keccak256(bytes(reason)) == keccak256(bytes("token already deployed")),
        "unexpected revert reason"
      );

      require(
        trexFactory.getToken("WATTON-001") == address(originalToken),
        "original token changed"
      );

      require(originalToken.totalSupply() == 0, "original supply changed");
    }
  }

  /// @notice Exposes token creation for revert testing.
  /// @param salt The unique token creation identifier.
  /// @return The created ERC-3643 token.
  function createTokenForTest(string calldata salt) external returns (Token) {
    require(msg.sender == address(this), "unauthorized test caller");

    return _createToken(salt);
  }

  /// @notice Checks initial agent role separation.
  function testInitialAgentRoles() public {
    // given
    _deployFixture();

    // when
    Token token = _createToken("WATTON-001");

    IdentityRegistry registry = IdentityRegistry(
      address(token.identityRegistry())
    );

    // then
    require(operatorAddress != address(0), "zero operator address");

    require(operatorAddress != ownerAddress, "owner and operator must differ");

    require(
      registry.isAgent(operatorAddress),
      "operator is not registry agent"
    );

    require(registry.isAgent(address(token)), "token is not registry agent");

    require(!token.isAgent(operatorAddress), "operator is token agent");

    require(!token.isAgent(ownerAddress), "owner is token agent");
  }

  /// @notice Checks that an operator cannot grant token agent roles.
  function testOperatorCannotAddTokenAgent() public {
    // given
    _deployFixture();
    Token token = _createToken("WATTON-001");

    TokenCreationOperator operator = TokenCreationOperator(operatorAddress);

    // when
    try operator.addTokenAgent(token, operatorAddress) {
      revert("operator granted agent role");
    } catch Error(string memory reason) {
      // then
      require(
        keccak256(bytes(reason)) ==
          keccak256(bytes("Ownable: caller is not the owner")),
        "unexpected revert reason"
      );

      require(!token.isAgent(operatorAddress), "operator became token agent");
    }
  }

  /// @notice Checks that an operator cannot create token suites.
  function testOperatorCannotCreateToken() public {
    // given
    _deployFixture();
    Token originalToken = _createToken("WATTON-001");

    TokenCreationOperator operator = TokenCreationOperator(operatorAddress);

    ITREXFactory.TokenDetails memory tokenDetails = _buildTokenDetails();

    ITREXFactory.ClaimDetails memory claimDetails = _buildClaimDetails();

    // when
    try
      operator.deployToken(
        trexFactory,
        "WATTON-002",
        tokenDetails,
        claimDetails
      )
    {
      revert("operator created token");
    } catch Error(string memory reason) {
      // then
      require(
        keccak256(bytes(reason)) ==
          keccak256(bytes("Ownable: caller is not the owner")),
        "unexpected revert reason"
      );

      require(
        trexFactory.getToken("WATTON-002") == address(0),
        "unauthorized token created"
      );

      require(
        trexFactory.getToken("WATTON-001") == address(originalToken),
        "original token changed"
      );
    }
  }

  /// @notice Checks that an unauthorized caller cannot create token suites.
  function testUnauthorizedCallerCannotCreateToken() public {
    // given
    _deployFixture();
    _createToken("WATTON-001");

    TokenCreationOperator unauthorizedCaller = new TokenCreationOperator();

    ITREXFactory.TokenDetails memory tokenDetails = _buildTokenDetails();

    ITREXFactory.ClaimDetails memory claimDetails = _buildClaimDetails();

    // when
    try
      unauthorizedCaller.deployToken(
        trexFactory,
        "WATTON-002",
        tokenDetails,
        claimDetails
      )
    {
      revert("unauthorized token creation");
    } catch Error(string memory reason) {
      // then
      require(
        keccak256(bytes(reason)) ==
          keccak256(bytes("Ownable: caller is not the owner")),
        "unexpected revert reason"
      );

      require(
        trexFactory.getToken("WATTON-002") == address(0),
        "unauthorized token created"
      );
    }
  }

  /// @notice Checks the initial claim topic configuration.
  function testInitialClaimTopics() public {
    // given
    _deployFixture();

    // when
    Token token = _createToken("WATTON-001");

    uint256[] memory claimTopics = token
      .identityRegistry()
      .topicsRegistry()
      .getClaimTopics();

    // then
    require(claimTopics.length == 1, "unexpected claim topic count");

    require(claimTopics[0] == 1, "unexpected claim topic");
  }

  /// @notice Checks the initial trusted issuer configuration.
  function testInitialTrustedIssuers() public {
    // given
    _deployFixture();

    // when
    Token token = _createToken("WATTON-001");

    ITrustedIssuersRegistry registry = token
      .identityRegistry()
      .issuersRegistry();

    IClaimIssuer[] memory issuers = registry.getTrustedIssuers();

    // then
    require(issuers.length == 1, "unexpected trusted issuer count");

    require(
      address(issuers[0]) == address(claimIssuer),
      "unexpected trusted issuer"
    );

    require(
      registry.isTrustedIssuer(address(claimIssuer)),
      "issuer is not trusted"
    );

    require(
      registry.hasClaimTopic(address(claimIssuer), 1),
      "issuer claim topic missing"
    );

    uint256[] memory issuerTopics = registry.getTrustedIssuerClaimTopics(
      issuers[0]
    );

    require(issuerTopics.length == 1, "unexpected issuer topic count");

    require(issuerTopics[0] == 1, "unexpected issuer topic");
  }

  /// @notice Checks the initial modular compliance configuration.
  function testInitialComplianceConfiguration() public {
    // given
    _deployFixture();

    // when
    Token token = _createToken("WATTON-001");

    ModularCompliance compliance = ModularCompliance(
      address(token.compliance())
    );

    address[] memory modules = compliance.getModules();

    // then
    require(modules.length == 0, "unexpected compliance modules");

    require(
      compliance.getTokenBound() == address(token),
      "compliance token mismatch"
    );
  }

  /// @notice Checks issuance integration and token agent separation.
  function testInitialIssuanceAgentIntegration() public {
    // given
    _deployFixture();

    Token token = _createToken("WATTON-001");

    InitialIssuance issuance = new InitialIssuance(token, operatorAddress);

    require(!token.isAgent(address(issuance)), "unexpected issuance agent");

    TokenCreationOperator operator = TokenCreationOperator(operatorAddress);

    // when
    try operator.addTokenAgent(token, address(issuance)) {
      revert("operator granted issuance agent");
    } catch Error(string memory reason) {
      require(
        keccak256(bytes(reason)) ==
          keccak256(bytes("Ownable: caller is not the owner")),
        "unexpected revert reason"
      );
    }

    require(!token.isAgent(address(issuance)), "unauthorized issuance agent");

    token.addAgent(address(issuance));

    // then
    require(
      address(issuance.token()) == address(token),
      "issuance token mismatch"
    );

    require(
      issuance.operator() == operatorAddress,
      "issuance operator mismatch"
    );

    require(token.owner() == ownerAddress, "owner mismatch");

    require(token.isAgent(address(issuance)), "issuance is not token agent");

    require(!token.isAgent(ownerAddress), "owner is token agent");

    require(!token.isAgent(operatorAddress), "operator is token agent");

    require(token.totalSupply() == 0, "initial supply not zero");
  }

  function _createToken(string memory salt) internal returns (Token) {
    if (operatorAddress == address(0)) {
      operatorAddress = address(new TokenCreationOperator());
    }

    ITREXFactory.TokenDetails memory tokenDetails = _buildTokenDetails();

    ITREXFactory.ClaimDetails memory claimDetails = _buildClaimDetails();

    trexFactory.deployTREXSuite(salt, tokenDetails, claimDetails);

    return Token(trexFactory.getToken(salt));
  }

  function _buildTokenDetails()
    internal
    view
    returns (ITREXFactory.TokenDetails memory)
  {
    address[] memory irAgents = new address[](1);
    irAgents[0] = operatorAddress;

    return
      ITREXFactory.TokenDetails({
        owner: ownerAddress,
        name: "WattON Biz 1.0",
        symbol: "WATT",
        decimals: 0,
        irs: address(0),
        ONCHAINID: address(0),
        irAgents: irAgents,
        tokenAgents: new address[](0),
        complianceModules: new address[](0),
        complianceSettings: new bytes[](0)
      });
  }

  function _buildClaimDetails()
    internal
    view
    returns (ITREXFactory.ClaimDetails memory)
  {
    uint256[] memory claimTopics = new uint256[](1);
    claimTopics[0] = 1;

    address[] memory issuers = new address[](1);
    issuers[0] = address(claimIssuer);

    uint256[][] memory issuerClaims = new uint256[][](1);
    issuerClaims[0] = new uint256[](1);
    issuerClaims[0][0] = 1;

    return
      ITREXFactory.ClaimDetails({
        claimTopics: claimTopics,
        issuers: issuers,
        issuerClaims: issuerClaims
      });
  }
}
