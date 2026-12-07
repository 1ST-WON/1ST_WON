package com.woncoin.broker.blockchain.controller;

import com.woncoin.broker.blockchain.dto.ChainHistory.Detail;
import com.woncoin.broker.blockchain.dto.ChainHistory.Filter;
import com.woncoin.broker.blockchain.dto.ChainHistory.Match;
import com.woncoin.broker.blockchain.dto.ChainHistory.Page;
import com.woncoin.broker.blockchain.service.ChainHistoryService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.WebDataBinder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.InitBinder;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ExtendedServletRequestDataBinder;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class ChainHistoryController {
  private final ChainHistoryService service;

  @InitBinder("filter")
  void queryParametersOnly(WebDataBinder binder) {
    ((ExtendedServletRequestDataBinder) binder).setHeaderPredicate(name -> false);
    binder.setFieldDefaultPrefix(null);
    binder.setFieldMarkerPrefix(null);
  }

  @GetMapping("/chain-operations")
  public Page list(@AuthenticationPrincipal Jwt jwt, @Valid @ModelAttribute Filter filter) {
    return service.list(jwt.getSubject(), filter);
  }

  @GetMapping("/chain-operations/{id}")
  public Detail get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
    return service.get(jwt.getSubject(), id);
  }

  @GetMapping("/chain-transaction-attempts/{txHash}")
  public Match find(@AuthenticationPrincipal Jwt jwt, @PathVariable String txHash) {
    return service.find(jwt.getSubject(), txHash);
  }
}
