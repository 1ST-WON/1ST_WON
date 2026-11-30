// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.17;

import {Token} from "@erc3643org/erc-3643/contracts/token/Token.sol";
import {IdentityRegistry} from "@erc3643org/erc-3643/contracts/registry/implementation/IdentityRegistry.sol";
import {IdentityRegistryStorage} from "@erc3643org/erc-3643/contracts/registry/implementation/IdentityRegistryStorage.sol";
import {ClaimTopicsRegistry} from "@erc3643org/erc-3643/contracts/registry/implementation/ClaimTopicsRegistry.sol";
import {TrustedIssuersRegistry} from "@erc3643org/erc-3643/contracts/registry/implementation/TrustedIssuersRegistry.sol";
import {ModularCompliance} from "@erc3643org/erc-3643/contracts/compliance/modular/ModularCompliance.sol";
import {TREXImplementationAuthority} from "@erc3643org/erc-3643/contracts/proxy/authority/TREXImplementationAuthority.sol";
import {ITREXImplementationAuthority} from "@erc3643org/erc-3643/contracts/proxy/authority/ITREXImplementationAuthority.sol";
import {TREXFactory} from "@erc3643org/erc-3643/contracts/factory/TREXFactory.sol";

import {Identity} from "@onchain-id/solidity/contracts/Identity.sol";
import {ClaimIssuer} from "@onchain-id/solidity/contracts/ClaimIssuer.sol";
import {ImplementationAuthority as IdentityImplementationAuthority} from "@onchain-id/solidity/contracts/proxy/ImplementationAuthority.sol";
import {IdFactory} from "@onchain-id/solidity/contracts/factory/IdFactory.sol";

/// @title TREX Test Fixture
/// @author 1ST_WON
/// @notice Provides a reusable ERC-3643 test environment.
abstract contract TREXFixture {
  TREXImplementationAuthority internal trexAuthority;
  IdentityImplementationAuthority internal identityAuthority;
  IdFactory internal idFactory;
  TREXFactory internal trexFactory;
  ClaimIssuer internal claimIssuer;

  address internal ownerAddress;

  function _deployFixture() internal {
    ownerAddress = address(this);

    _deployTREXAuthority();
    _deployIdentityFactory();

    trexFactory = new TREXFactory(address(trexAuthority), address(idFactory));

    trexAuthority.setTREXFactory(address(trexFactory));
    idFactory.addTokenFactory(address(trexFactory));

    claimIssuer = new ClaimIssuer(ownerAddress);
  }

  function _deployTREXAuthority() internal {
    Token tokenImplementation = new Token();
    IdentityRegistry irImplementation = new IdentityRegistry();
    IdentityRegistryStorage irsImplementation = new IdentityRegistryStorage();
    ClaimTopicsRegistry ctrImplementation = new ClaimTopicsRegistry();
    TrustedIssuersRegistry tirImplementation = new TrustedIssuersRegistry();
    ModularCompliance mcImplementation = new ModularCompliance();

    trexAuthority = new TREXImplementationAuthority(
      true,
      address(0),
      address(0)
    );

    ITREXImplementationAuthority.Version
      memory version = ITREXImplementationAuthority.Version({
        major: 4,
        minor: 1,
        patch: 3
      });

    ITREXImplementationAuthority.TREXContracts
      memory implementations = ITREXImplementationAuthority.TREXContracts({
        tokenImplementation: address(tokenImplementation),
        ctrImplementation: address(ctrImplementation),
        irImplementation: address(irImplementation),
        irsImplementation: address(irsImplementation),
        tirImplementation: address(tirImplementation),
        mcImplementation: address(mcImplementation)
      });

    trexAuthority.addAndUseTREXVersion(version, implementations);
  }

  function _deployIdentityFactory() internal {
    Identity identityImplementation = new Identity(ownerAddress, true);

    identityAuthority = new IdentityImplementationAuthority(
      address(identityImplementation)
    );

    idFactory = new IdFactory(address(identityAuthority));
  }
}
