package com.woncoin.issuer.report.dto;

import com.woncoin.issuer.global.paging.PageCondition;
import java.util.LinkedHashMap;
import java.util.Map;

// Broker 내부 조회로 넘길 page·size 쿼리다. 기본값을 채워 보내 Broker의 기본값에 기대지 않는다.
public final class BrokerPageQuery {

  private BrokerPageQuery() {}

  public static Map<String, Object> of(PageCondition page) {
    Map<String, Object> query = new LinkedHashMap<>();
    query.put("page", page.pageNumber());
    query.put("size", page.pageSize());
    return query;
  }
}
