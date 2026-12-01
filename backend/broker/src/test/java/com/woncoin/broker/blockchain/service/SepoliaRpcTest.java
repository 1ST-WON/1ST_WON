package com.woncoin.broker.blockchain.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;

import com.woncoin.broker.blockchain.BlockchainQueryErrorCode;
import com.woncoin.broker.blockchain.dto.NetworkStatus.OperatorFeeStatus;
import com.woncoin.common.exception.BusinessException;
import java.io.IOException;
import java.net.http.HttpClient;
import java.net.http.HttpResponse;
import java.util.ArrayDeque;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import tools.jackson.databind.json.JsonMapper;

class SepoliaRpcTest {

  private static final String HASH = "0x" + "a".repeat(64);
  private static final String OTHER_HASH = "0x" + "b".repeat(64);
  private final HttpClient client = mock(HttpClient.class);
  private final SepoliaRpc rpc =
      new SepoliaRpc(
          new MockEnvironment()
              .withProperty("BLOCKCHAIN_CHAIN_ID", "11155111")
              .withProperty("BLOCKCHAIN_RPC_URL", "https://rpc.example.test/test-only")
              .withProperty("BLOCKCHAIN_OPERATOR_ADDRESS", "0x" + "1".repeat(40)),
          JsonMapper.builder().build(),
          client);

  @Test
  void 확정_블록과_운영_계정의_가스_상태를_조회한다() throws Exception {
    // given
    givenReplies(
        "\"0xaa36a7\"", block("0xa", HASH), block("0xb", OTHER_HASH), "\"0x5208\"", "\"0x1\"");
    // when
    var status = rpc.networkStatus();
    // then
    assertThat(status.chainId()).isEqualTo("11155111");
    assertThat(status.latestBlock()).isEqualTo("11");
    assertThat(status.finalizedBlock()).isEqualTo("10");
    assertThat(status.writeEnabled()).isTrue();
    assertThat(status.operatorFeeStatus()).isEqualTo(OperatorFeeStatus.SUFFICIENT);
  }

  @Test
  void 잔액이_양수여도_가스비에_못_미치면_쓰기가_비활성이다() throws Exception {
    // given
    givenReplies(
        "\"0xaa36a7\"", block("0xa", HASH), block("0xb", OTHER_HASH), "\"0x5207\"", "\"0x1\"");
    // when
    var status = rpc.networkStatus();
    // then
    assertThat(status.writeEnabled()).isFalse();
    assertThat(status.operatorFeeStatus()).isEqualTo(OperatorFeeStatus.INSUFFICIENT);
  }

  @Test
  void 다른_체인이면_블록과_잔액을_조회하지_않는다() throws Exception {
    // given
    givenReplies("\"0x1\"");
    // when
    var error = assertThatExceptionOfType(BusinessException.class).isThrownBy(rpc::networkStatus);
    // then
    error.satisfies(exception ->
        assertThat(exception.getErrorCode()).isEqualTo(BlockchainQueryErrorCode.CHAIN_MISMATCH));
    then(client).should(times(1)).send(any(), any());
  }

  @Test
  void RPC_오류에서_URL과_예외_원인을_노출하지_않는다() throws Exception {
    // given
    given(client.send(any(), any()))
        .willThrow(new IOException("https://rpc.example.test/test-only"));
    // when
    var error = assertThatExceptionOfType(BusinessException.class).isThrownBy(rpc::networkStatus);
    // then
    error.withMessage("BC-001").withNoCause();
  }

  @Test
  void 정규_체인의_확정_블록_높이를_반환한다() throws Exception {
    // given
    givenReplies("\"0xaa36a7\"", block("0xb", OTHER_HASH), block("0xa", HASH), block("0xa", HASH));
    // when
    var number = rpc.finalizedBlockNumber(HASH);
    // then
    assertThat(number).hasToString("10");
  }

  @Test
  void 확정_높이_이하여도_정규_블록이_아니면_거절한다() throws Exception {
    // given
    givenReplies(
        "\"0xaa36a7\"", block("0xb", OTHER_HASH), block("0xa", HASH), block("0xa", OTHER_HASH));
    // when
    var error =
        assertThatExceptionOfType(BusinessException.class)
            .isThrownBy(() -> rpc.finalizedBlockNumber(HASH));
    // then
    error.satisfies(exception ->
        assertThat(exception.getErrorCode())
            .isEqualTo(BlockchainQueryErrorCode.BLOCK_NOT_FINALIZED));
  }

  @Test
  void 확정_높이보다_높은_블록은_거절한다() throws Exception {
    // given
    givenReplies("\"0xaa36a7\"", block("0xa", OTHER_HASH), block("0xb", HASH));
    // when
    var error =
        assertThatExceptionOfType(BusinessException.class)
            .isThrownBy(() -> rpc.finalizedBlockNumber(HASH));
    // then
    error.satisfies(exception ->
        assertThat(exception.getErrorCode())
            .isEqualTo(BlockchainQueryErrorCode.BLOCK_NOT_FINALIZED));
    then(client).should(times(3)).send(any(), any());
  }

  private String block(String number, String hash) {
    return """
    {"number":"%s","hash":"%s"}
    """
        .formatted(number, hash);
  }

  private void givenReplies(String... json) throws Exception {
    var responses = new ArrayDeque<HttpResponse<String>>();
    for (String reply : json) {
      responses.add(result(reply));
    }
    given(client.<String>send(any(), any())).willAnswer(invocation -> responses.removeFirst());
  }

  @SuppressWarnings("unchecked")
  private HttpResponse<String> result(String json) {
    HttpResponse<String> response = mock(HttpResponse.class);
    given(response.statusCode()).willReturn(200);
    given(response.body())
        .willReturn(
            """
            {"jsonrpc":"2.0","id":1,"result":%s}
            """
                .formatted(json));
    return response;
  }
}
