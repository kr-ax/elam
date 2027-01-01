# PinWlan library

Connects the NUCLEO-C031C6 to the network through the Wi-Fi module ESP32-C3 (AT firmware by Espressif). Wiring: 5V to 5V, GND to GND,
7 to PB7 (D0), 6 to PB6 (D1).

```cpp
#include <PinWlan.h>
Uart Serial1(PB7, PB6);
PinWlan wlan(Serial1);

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
| `post(url, data)`, `post(url, data, answer)` | send data; if the text starts with `{` or `[`, as JSON |
| `mqtt(broker, name)`, `mqtt(broker, name, port, user, password)` | connect to the broker; port 8883 = encrypted |
| `publish(topic, text)`, `publish(topic, text, true)` | send a message, with `true` as a retained message |
| `subscribe(topic)` | subscribe to a topic |
| `receive(topic, text)` | `true` if there is a new message |
| `connect(host, port)`, `connectUdp(host, port)` | free TCP or UDP connection |
| `send(text)`, `read(text)`, `close()` | send, receive, close |
| `server(port)` | start your own web server |
| `request(path)`, `answer(html)` | request of a browser, e.g. `/on`, and the answer to it; a page of at most about 2500 characters, with `answer("")` the browser gets error 404 |

All functions returning `bool` deliver `true` if it worked. If `publish` returns `false`, the broker is usually gone: call `mqtt` and
`subscribe` again. Without this call the module reconnects by itself after about 10 s and subscribes again.
If the module is not connected, `begin` returns `false` after 7 s and all other functions at once.

**View your own web page:** in Machinula click the Wi-Fi module as soon as the web server is running. This works without a network. For phones and
other computers switch on “Real network” at the module in VS Code (right-click).

## Limits

| Area | Limit |
|---|---|
| Web client | The first 1500 characters of an answer arrive. The address may have 230 characters, 190 for post with JSON. With post you can send about 3000 characters. Headers of your own, e.g. for an API key, are not possible. The module does not follow redirects (status 301 and 302). With an error such as 404, get returns false, but the text of the answer still arrives. With https the certificate is not checked. |
| Web server | A page that grows with += may have about 2500 characters. With `page.reserve(5000)` before that it is about 5000. Images do not fit. Up to 4 browsers can be connected at the same time, they are served one after another. In Machinula further ones wait a moment, the real module turns them away. The program only receives the path, e.g. /led?wert=50, no form data sent with POST. The library answers requests such as PUT and DELETE with 405. There is only http, no https. |
| MQTT | When sending, topic and text together may have 230 characters, a topic at most 128. Messages of up to about 1000 characters can be received, longer ones arrive in several parts. 8 messages are kept, after that the oldest one is dropped. One broker, QoS 0. With port 8883 the connection is encrypted, the certificate of the broker is not checked. |
| TCP and UDP | One connection at a time. read returns up to 1500 characters, the rest waits in the module. |
| Wi-Fi | 2.4 GHz with name and password. Networks with a user name (WPA2 Enterprise) or a login page do not work. |
| Memory | A small web server takes up 79 % of the flash, with MQTT, sensor and push button it is 85 %. |
| Waiting times | Browsers and TCP data wait in the module. MQTT messages are sent at once, and the receive buffer only holds 256 characters: messages are lost during a long delay(), so use millis() instead. |

In addresses and MQTT, umlauts, commas, quotation marks and \ count twice. The values were measured in the simulator; if your program needs a lot of RAM, less will fit.

The AT firmware must be version 3.3 or newer; the library was compared with the description of 4.1.1.

**Programs with the old name:** Up to version 1.1.0 the library was called ElamWlan. Programs with `#include <ElamWlan.h>` and `ElamWlan`
keep working without any change, the file `ElamWlan.h` passes them on to PinWlan. Replace the folder `lib/ElamWlan` in an old project with
`lib/PinWlan`, or simply leave it as it is.

**Arduino IDE:** load `machinula-wlan-arduino.zip` from the `download` folder via **Sketch → Include Library → Add .ZIP Library…**.
If long messages arrive only in part, put a file `build_opt.h` with the line `-DSERIAL_RX_BUFFER_SIZE=256` next to the sketch.

GNU GPL version 3 or later (see `LICENSE`), Copyright (c) 2026 Alexander Kramer
