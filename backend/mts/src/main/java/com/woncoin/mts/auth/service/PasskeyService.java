package com.woncoin.mts.auth.service;

import com.webauthn4j.converter.util.ObjectConverter;
import com.webauthn4j.data.attestation.AttestationObject;
import com.webauthn4j.util.exception.WebAuthnException;
import com.woncoin.common.exception.BusinessException;
import com.woncoin.common.security.AuthErrorCode;
import com.woncoin.mts.auth.dto.LoginResponse;
import com.woncoin.mts.auth.dto.PasskeyOptions;
import com.woncoin.mts.auth.dto.PasskeyRequest;
import com.woncoin.mts.auth.entity.User;
import com.woncoin.mts.auth.repository.PasskeyRepository;
import com.woncoin.mts.auth.repository.UserRepository;
import java.net.URI;
import java.time.Duration;
import java.util.Arrays;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcOperations;
import org.springframework.security.web.webauthn.api.AttestationConveyancePreference;
import org.springframework.security.web.webauthn.api.AuthenticatorAssertionResponse;
import org.springframework.security.web.webauthn.api.AuthenticatorAttestationResponse;
import org.springframework.security.web.webauthn.api.AuthenticatorResponse;
import org.springframework.security.web.webauthn.api.AuthenticatorSelectionCriteria;
import org.springframework.security.web.webauthn.api.Bytes;
import org.springframework.security.web.webauthn.api.ImmutablePublicKeyCredentialUserEntity;
import org.springframework.security.web.webauthn.api.PublicKeyCredential;
import org.springframework.security.web.webauthn.api.PublicKeyCredentialCreationOptions;
import org.springframework.security.web.webauthn.api.PublicKeyCredentialParameters;
import org.springframework.security.web.webauthn.api.PublicKeyCredentialRequestOptions;
import org.springframework.security.web.webauthn.api.PublicKeyCredentialRpEntity;
import org.springframework.security.web.webauthn.api.PublicKeyCredentialType;
import org.springframework.security.web.webauthn.api.PublicKeyCredentialUserEntity;
import org.springframework.security.web.webauthn.api.ResidentKeyRequirement;
import org.springframework.security.web.webauthn.api.UserVerificationRequirement;
import org.springframework.security.web.webauthn.jackson.WebauthnJacksonModule;
import org.springframework.security.web.webauthn.management.ImmutableRelyingPartyRegistrationRequest;
import org.springframework.security.web.webauthn.management.JdbcPublicKeyCredentialUserEntityRepository;
import org.springframework.security.web.webauthn.management.JdbcUserCredentialRepository;
import org.springframework.security.web.webauthn.management.RelyingPartyAuthenticationRequest;
import org.springframework.security.web.webauthn.management.RelyingPartyPublicKey;
import org.springframework.security.web.webauthn.management.Webauthn4JRelyingPartyOperations;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

@Service
public class PasskeyService {

  private static final Duration LIFETIME = Duration.ofMinutes(5);
  private static final int MAX_CREDENTIAL_JSON_LENGTH = 32768;

  private final PasskeyRepository passkeys;
  private final PasskeyChallengeService challenges;
  private final UserRepository users;
  private final AuthService auth;
  private final JdbcPublicKeyCredentialUserEntityRepository userEntities;
  private final PublicKeyCredentialRpEntity rp;
  private final Webauthn4JRelyingPartyOperations webauthn;
  private final ObjectConverter credentialConverter = new ObjectConverter();
  private final JsonMapper mapper =
      JsonMapper.builder()
          .addModule(new WebauthnJacksonModule())
          .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
          .build();

  public PasskeyService(
      PasskeyRepository passkeys,
      PasskeyChallengeService challenges,
      UserRepository users,
      AuthService auth,
      JdbcOperations jdbc,
      @Value("${mts.passkey.rp-id}") String rpId,
      @Value("${mts.passkey.origin}") String origin) {
    this.passkeys = passkeys;
    this.challenges = challenges;
    this.users = users;
    this.auth = auth;
    this.userEntities = new JdbcPublicKeyCredentialUserEntityRepository(jdbc);
    if (rpId.isBlank() && origin.isBlank()) {
      this.rp = null;
      this.webauthn = null;
    } else {
      validateOrigin(rpId, origin);
      this.rp = PublicKeyCredentialRpEntity.builder().id(rpId).name("1ST WON MTS").build();
      this.webauthn =
          new Webauthn4JRelyingPartyOperations(
              userEntities, new JdbcUserCredentialRepository(jdbc), rp, Set.of(origin));
    }
  }

  @Transactional
  public PasskeyOptions registrationOptions(long userId) {
    requireConfigured();
    User user = registrationUser(userId);
    PublicKeyCredentialUserEntity entity = userEntities.findByUsername(user.getLoginId());
    if (entity == null) {
      entity =
          ImmutablePublicKeyCredentialUserEntity.builder()
              .id(Bytes.random())
              .name(user.getLoginId())
              .displayName(user.getLoginId())
              .build();
      userEntities.save(entity);
    }
    Bytes challenge = Bytes.random();
    return options(userId, challenge, creationOptions(entity, challenge));
  }

  @Transactional
  public void register(long userId, PasskeyRequest request) {
    requireConfigured();
    User user = registrationUser(userId);
    Bytes challenge = challenges.consume(request.requestId(), userId);
    PublicKeyCredentialUserEntity entity = userEntities.findByUsername(user.getLoginId());
    if (entity == null) throw rejected();
    verified(() -> {
      PublicKeyCredential<AuthenticatorAttestationResponse> credential =
          parse(request, AuthenticatorAttestationResponse.class);
      var attestation =
          credentialConverter
              .getCborConverter()
              .readValue(
                  credential.getResponse().getAttestationObject().getBytes(),
                  AttestationObject.class);
      var attested = attestation.getAuthenticatorData().getAttestedCredentialData();
      if (attested == null
          || !Arrays.equals(credential.getRawId().getBytes(), attested.getCredentialId())) {
        throw rejected();
      }
      passkeys.lockRegistration(credential.getRawId().toBase64UrlString());
      return webauthn.registerCredential(
          new ImmutableRelyingPartyRegistrationRequest(
              creationOptions(entity, challenge),
              new RelyingPartyPublicKey(credential, "MTS 패스키")));
    });
  }

  @Transactional
  public PasskeyOptions authenticationOptions() {
    requireConfigured();
    Bytes challenge = Bytes.random();
    return options(null, challenge, requestOptions(challenge));
  }

  @Transactional
  public LoginResponse login(PasskeyRequest request) {
    requireConfigured();
    Bytes challenge = challenges.consume(request.requestId(), null);
    var entity =
        verified(() -> {
          PublicKeyCredential<AuthenticatorAssertionResponse> credential =
              parse(request, AuthenticatorAssertionResponse.class);
          passkeys.lockCredential(credential.getRawId().toBase64UrlString());
          var owner =
              webauthn.authenticate(
                  new RelyingPartyAuthenticationRequest(requestOptions(challenge), credential));
          if (!owner.getId().equals(credential.getResponse().getUserHandle())) throw rejected();
          return owner;
        });
    User user = users.findByLoginId(entity.getName()).orElseThrow(PasskeyService::rejected);
    if (!user.isActive()) throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    return auth.issueToken(user);
  }

  private PasskeyOptions options(Long userId, Bytes challenge, Object publicKey) {
    UUID id = UUID.randomUUID();
    passkeys.store(id, userId, challenge.getBytes(), LIFETIME);
    return new PasskeyOptions(id, mapper.valueToTree(publicKey));
  }

  private PublicKeyCredentialCreationOptions creationOptions(
      PublicKeyCredentialUserEntity user, Bytes challenge) {
    return PublicKeyCredentialCreationOptions.builder()
        .rp(rp)
        .user(user)
        .challenge(challenge)
        .timeout(LIFETIME)
        .pubKeyCredParams(PublicKeyCredentialParameters.ES256, PublicKeyCredentialParameters.RS256)
        .attestation(AttestationConveyancePreference.NONE)
        .authenticatorSelection(
            AuthenticatorSelectionCriteria.builder()
                .residentKey(ResidentKeyRequirement.REQUIRED)
                .userVerification(UserVerificationRequirement.REQUIRED)
                .build())
        .build();
  }

  private PublicKeyCredentialRequestOptions requestOptions(Bytes challenge) {
    return PublicKeyCredentialRequestOptions.builder()
        .rpId(rp.getId())
        .challenge(challenge)
        .timeout(LIFETIME)
        .userVerification(UserVerificationRequirement.REQUIRED)
        .build();
  }

  private <T extends AuthenticatorResponse> PublicKeyCredential<T> parse(
      PasskeyRequest request, Class<T> responseType) {
    String json = request.credential().toString();
    if (json.length() > MAX_CREDENTIAL_JSON_LENGTH) throw rejected();
    var type =
        mapper.getTypeFactory().constructParametricType(PublicKeyCredential.class, responseType);
    PublicKeyCredential<T> credential = mapper.readValue(json, type);
    if (credential == null
        || !PublicKeyCredentialType.PUBLIC_KEY.equals(credential.getType())
        || !credential.getRawId().toBase64UrlString().equals(credential.getId())) {
      throw rejected();
    }
    var clientData = mapper.readTree(credential.getResponse().getClientDataJSON().getBytes());
    if (clientData.has("topOrigin") || clientData.path("crossOrigin").asBoolean(false))
      throw rejected();
    return credential;
  }

  private <T> T verified(Supplier<T> verify) {
    try {
      return verify.get();
    } catch (WebAuthnException | JacksonException | IllegalArgumentException ex) {
      throw rejected();
    }
  }

  private User registrationUser(long id) {
    User user =
        users
            .findForPasskeyRegistration(id)
            .orElseThrow(() -> new BusinessException(AuthErrorCode.INVALID_TOKEN));
    if (!user.isActive()) throw new BusinessException(AuthErrorCode.INACTIVE_ACCOUNT);
    return user;
  }

  private void requireConfigured() {
    if (webauthn == null) throw new BusinessException(PasskeyErrorCode.UNAVAILABLE);
  }

  private static BusinessException rejected() {
    return new BusinessException(PasskeyErrorCode.REJECTED);
  }

  private static void validateOrigin(String rpId, String origin) {
    URI uri = URI.create(origin);
    boolean allowedScheme =
        "https".equals(uri.getScheme())
            || ("localhost".equals(rpId) && "http".equals(uri.getScheme()));
    if (!allowedScheme
        || !rpId.equals(uri.getHost())
        || !origin.equals(uri.getScheme() + "://" + uri.getRawAuthority())
        || uri.getUserInfo() != null) {
      throw new IllegalArgumentException("MTS 패스키 RP ID와 Origin 설정이 올바르지 않습니다.");
    }
  }
}
