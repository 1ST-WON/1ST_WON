package com.woncoin.issuer.global.exception;

import org.springframework.http.HttpStatus;

public interface ErrorCode {

  HttpStatus getStatus();

  String getCode();

  String getDetail();
}
