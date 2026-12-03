package com.woncoin.common.architecture.fake.controller;

import com.woncoin.common.architecture.fake.service.FakeService;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ServiceUsingController {

  private FakeService service;
}
