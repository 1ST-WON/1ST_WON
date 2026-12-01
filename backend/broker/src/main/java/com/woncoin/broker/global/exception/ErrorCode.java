package com.woncoin.broker.global.exception;

import org.springframework.http.HttpStatus;

public interface ErrorCode {

  HttpStatus getStatus();

  String getCode();

  String getDetail();
}
