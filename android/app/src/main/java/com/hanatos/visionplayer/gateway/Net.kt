package com.hanatos.visionplayer.gateway

import java.net.Inet4Address
import java.net.NetworkInterface

/**
 * Сетевые помощники: адрес приставки в локальной сети.
 *
 * На телевизоре плагин обращается к шлюзу по этому адресу,
 * на самой приставке — по 127.0.0.1.
 */
object Net {

    /** Первый IPv4-адрес устройства в локальной сети (или null, если сети нет). */
    fun localAddress(): String? {
        return try {
            val interfaces = NetworkInterface.getNetworkInterfaces() ?: return null

            for (network in interfaces) {
                if (!network.isUp || network.isLoopback) continue

                for (address in network.inetAddresses) {
                    if (address is Inet4Address && !address.isLoopbackAddress && address.isSiteLocalAddress) {
                        return address.hostAddress
                    }
                }
            }

            null
        } catch (error: Exception) {
            null
        }
    }

    /** Полный адрес шлюза для настроек плагина. */
    fun gatewayUrl(port: Int): String {
        val host = localAddress() ?: "127.0.0.1"
        return "http://$host:$port"
    }
}
