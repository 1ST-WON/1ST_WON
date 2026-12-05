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
    issuer-dist = "target:issuer"
    broker-dist = "target:broker"
    mts-dist = "target:mts"
  }
  tags = ["won-frontend-nginx:local"]
}
