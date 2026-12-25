# ElamWlan library

Connects the NUCLEO-C031C6 to the network through the Wi-Fi module ESP32-C3 (AT firmware by Espressif). Wiring: 5V to 5V, GND to GND,
7 to PB7 (D0), 6 to PB6 (D1).

```cpp
#include <ElamWlan.h>
Uart Serial1(PB7, PB6);
ElamWlan wlan(Serial1);

void setup() {
  wlan.begin("school", "password");
  wlan.mqtt("test.mosquitto.org", "class-4711-group1");
  wlan.publish("class-4711/group1/temp", "21.5");
}
void loop() {}
```

| Function | Meaning |
|---|---|
| `begin(network, password)` | restart the module and connect to the Wi-Fi (takes a few seconds) |
| `ip()` | address of the module |
| `get(url, answer)` | fetch a web page or web service, at most 1500 characters end up in `answer` |
| `post(url, data)`, `post(url, data, answer)` | send data; if the text starts with `{`, as JSON |
| `mqtt(broker, name)`, `mqtt(broker, name, port, user, password)` | connect to the broker; port 8883 = encrypted |
| `publish(topic, text)`, `publish(topic, text, true)` | send a message, with `true` as a retained message |
| `subscribe(topic)` | subscribe to a topic |
| `receive(topic, text)` | `true` if there is a new message |
| `connect(host, port)`, `connectUdp(host, port)` | free TCP or UDP connection |
| `send(text)`, `read(text)`, `close()` | send, receive, close |
| `server(port)` | start your own web server |
| `request(path)`, `answer(html)` | request of a browser, e.g. `/on`, and the answer to it; a page of at most about 2000 characters |

All functions returning `bool` deliver `true` if it worked. If `publish` returns `false`, the broker is usually gone: call `mqtt` and
`subscribe` again.

## Limits

| Area | Limit |
|---|---|
| Web client | The first 1500 characters of an answer arrive. The address may have 230 characters, 190 for post with JSON. With post you can send about 3000 characters. Headers of your own, e.g. for an API key, are not possible. With https the certificate is not checked. |
| Web server | A page may have about 2000 characters, images do not fit. Up to 4 browsers can be connected at the same time, they are served one after another. The program only receives the path, e.g. /led?wert=50, no form data sent with POST. There is only http, no https. |
| MQTT | When sending, topic and text together may have 230 characters, up to 1500 can be received. 4 messages are kept, after that the oldest one is dropped. One broker, QoS 0. |
| TCP and UDP | One connection at a time, up to 1500 characters received at once. |
| Wi-Fi | 2.4 GHz with name and password. Networks with a user name (WPA2 Enterprise) or a login page do not work. |
| Memory | A small web server takes up 76 % of the flash, with MQTT, sensor and push button it is 82 %. |
| Waiting times | The receive buffer holds 256 characters. Data is lost during a long delay(), so use millis() instead. |

In addresses and MQTT, umlauts, commas, quotation marks and \ count twice. The values were measured in the simulator; if your program needs a lot of RAM, less will fit.

**Arduino IDE:** load `elam-wlan-arduino.zip` from the `download` folder via **Sketch → Include Library → Add .ZIP Library…**.
If long messages arrive only in part, put a file `build_opt.h` with the line `-DSERIAL_RX_BUFFER_SIZE=256` next to the sketch.

MIT License, Copyright (c) 2026 Alexander Kramer
