package com.hanatos.visionplayer.gateway.core

import org.json.JSONArray
import org.json.JSONObject

/**
 * Вспомогательные функции для сборки JSON-ответов шлюза.
 *
 * Используется org.json из состава Android — внешние библиотеки не нужны.
 * Важная деталь: JSONObject.put(key, null) удаляет ключ, поэтому для явных
 * null-ов подставляется JSONObject.NULL.
 */
object Json {

    /** Кладёт число; нечисловые значения (NaN, Infinity) превращаются в null. */
    fun put(target: JSONObject, key: String, value: Double?) {
        if (value == null || value.isNaN() || value.isInfinite()) {
            target.put(key, JSONObject.NULL)
        } else {
            target.put(key, value)
        }
    }

    fun put(target: JSONObject, key: String, value: Int?) {
        target.put(key, value ?: JSONObject.NULL)
    }

    fun put(target: JSONObject, key: String, value: Long?) {
        target.put(key, value ?: JSONObject.NULL)
    }

    fun put(target: JSONObject, key: String, value: Boolean?) {
        target.put(key, value ?: JSONObject.NULL)
    }

    fun put(target: JSONObject, key: String, value: String?) {
        target.put(key, value ?: JSONObject.NULL)
    }

    /** Массив строк. */
    fun strings(items: List<String>): JSONArray {
        val array = JSONArray()
        items.forEach { array.put(it) }
        return array
    }

    /** Массив объектов. */
    fun objects(items: List<JSONObject>): JSONArray {
        val array = JSONArray()
        items.forEach { array.put(it) }
        return array
    }
}
