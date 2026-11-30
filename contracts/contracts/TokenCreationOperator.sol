// SPDX-License-Identifier: GPL-3.0
pragma solidity 0.8.17;

import {ITREXFactory} from "@erc3643org/erc-3643/contracts/factory/ITREXFactory.sol";
import {Token} from "@erc3643org/erc-3643/contracts/token/Token.sol";

/// @title Token Creation Test Caller
/// @author 1ST_WON
/// @notice Simulates external callers for permission tests.
contract TokenCreationOperator {
  /// @notice Attempts to create a token suite.
  /// @param factory The TREX Factory to call.
  /// @param salt The unique token creation identifier.
  /// @param tokenDetails The token configuration.
  /// @param claimDetails The claim configuration.
  function deployToken(
    ITREXFactory factory,
    string calldata salt,
    ITREXFactory.TokenDetails calldata tokenDetails,
    ITREXFactory.ClaimDetails calldata claimDetails
  ) external {
    factory.deployTREXSuite(salt, tokenDetails, claimDetails);
  }

  /// @notice Attempts to grant a token agent role.
  /// @param token The token to manage.
  /// @param agent The address to grant the agent role.
  function addTokenAgent(Token token, address agent) external {
    token.addAgent(agent);
  }
}
