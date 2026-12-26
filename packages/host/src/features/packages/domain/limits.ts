const megabyte = 1_048_576

export const packageLimits = Object.freeze({
  archiveBytes: 20 * megabyte,
  unpackedBytes: 50 * megabyte,
  fileBytes: 10 * megabyte,
  entries: 2_000,
  downloadSeconds: 60,
})
