import { BlockList, isIP } from "node:net"

// Two lists: one list would match every IPv4 address against the IPv6 ranges that embed IPv4.
const listOf = (family: "ipv4" | "ipv6", ranges: readonly (readonly [string, number])[]): BlockList => {
  const list = new BlockList()
  for (const [network, prefix] of ranges) {
    list.addSubnet(network, prefix, family)
  }
  return list
}

const ipv4 = listOf("ipv4", [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
])

const ipv6 = listOf("ipv6", [
  ["::", 128], ["::1", 128], ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8], ["2001:db8::", 32],
  // Addresses that carry an IPv4 address are refused as a whole.
  ["::", 96], ["::ffff:0:0", 96], ["::ffff:0:0:0", 96], ["64:ff9b::", 96], ["64:ff9b:1::", 48], ["2001::", 32], ["2002::", 16],
])

/** Whether no plugin may reach this address. What is not a plain IP address is blocked. */
export const blockedAddress = (address: string): boolean => {
  const family = isIP(address)
  if (family === 0 || address.includes("%")) {
    return true
  }
  return family === 4 ? ipv4.check(address, "ipv4") : ipv6.check(address, "ipv6")
}
