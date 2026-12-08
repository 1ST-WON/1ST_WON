import { apiError, bearer, mtsApi } from "@/shared/api/client";

const authenticatorHints = ["client-device", "hybrid"];

export class PasskeyUnavailable extends Error {}

function checkSupport() {
  if (
    !window.isSecureContext ||
    typeof PublicKeyCredential === "undefined" ||
    typeof PublicKeyCredential.parseCreationOptionsFromJSON !== "function" ||
    typeof PublicKeyCredential.parseRequestOptionsFromJSON !== "function"
  ) {
    throw new PasskeyUnavailable(
      "이 브라우저에서는 패스키를 사용할 수 없어요. 아이디로 로그인해 주세요.",
    );
  }
}

async function getCredential(options: Promise<Credential | null>) {
  const result = await options;
  if (!(result instanceof PublicKeyCredential)) {
    throw new PasskeyUnavailable(
      "기기 인증을 완료하지 못했어요. 다시 시도해 주세요.",
    );
  }
  return result.toJSON();
}

export async function registerPasskey(accessToken: string) {
  checkSupport();
  const headers = bearer(accessToken);
  const options = await mtsApi.POST(
    "/api/v1/mts/auth/passkeys/registration/options",
    { headers },
  );
  if (!options.data) throw apiError(options.response, options.error);
  const publicKey = {
    ...PublicKeyCredential.parseCreationOptionsFromJSON(
      options.data
        .publicKey as unknown as PublicKeyCredentialCreationOptionsJSON,
    ),
    hints: authenticatorHints,
  };
  const credential = await getCredential(
    navigator.credentials.create({ publicKey }),
  );
  const result = await mtsApi.POST(
    "/api/v1/mts/auth/passkeys/registration/verify",
    { headers, body: { requestId: options.data.requestId, credential } },
  );
  if (!result.response.ok) throw apiError(result.response, result.error);
}

export async function loginWithPasskey() {
  checkSupport();
  const options = await mtsApi.POST(
    "/api/v1/mts/auth/passkeys/authentication/options",
  );
  if (!options.data) throw apiError(options.response, options.error);
  const publicKey = {
    ...PublicKeyCredential.parseRequestOptionsFromJSON(
      options.data
        .publicKey as unknown as PublicKeyCredentialRequestOptionsJSON,
    ),
    hints: authenticatorHints,
  };
  const credential = await getCredential(
    navigator.credentials.get({ publicKey }),
  );
  const result = await mtsApi.POST(
    "/api/v1/mts/auth/passkeys/authentication/verify",
    { body: { requestId: options.data.requestId, credential } },
  );
  if (!result.data) throw apiError(result.response, result.error);
  return result.data;
}
