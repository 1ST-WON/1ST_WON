target "issuer" {
  dockerfile = "frontend/issuer/Dockerfile"
}

target "broker" {
  dockerfile = "frontend/broker/Dockerfile"
}

target "mts" {
  dockerfile = "frontend/mts/Dockerfile"
}

target "nginx" {
  dockerfile = "frontend/Dockerfile"
  contexts = {
    "issuer-dist:build" = "target:issuer"
    "broker-dist:build" = "target:broker"
    "mts-dist:build"    = "target:mts"
  }
  tags = ["won-frontend-nginx:local"]
}
