FROM rust@sha256:686a437ead83701e8f871e66e838c3ec55f46b5fc235b025756396ac823bdc51 AS build
WORKDIR /build/fixtures/extism-title-profile
COPY fixtures/extism-title-profile/ ./
COPY fixtures/extism-native-profile/src/profile.rs fixtures/extism-native-profile/src/preflight-policy.rs /build/fixtures/extism-native-profile/src/
ENV CARGO_BUILD_JOBS=2
RUN cargo +1.97.0 build --locked --bin ef-title-compile --bin ef-title-worker
FROM rust@sha256:686a437ead83701e8f871e66e838c3ec55f46b5fc235b025756396ac823bdc51
COPY --from=build /build/fixtures/extism-title-profile/target/debug/ef-title-compile /app/ef-title-compile
COPY --from=build /build/fixtures/extism-title-profile/target/debug/ef-title-worker /app/ef-title-worker
USER 65534:65534
WORKDIR /tmp
