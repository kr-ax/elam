# 1 How to use this manual

ELAM is your lab for automation and microcontrollers. The name stands for **E**ducational **L**ab for **A**utomation and **M**icrocontrollers. You write a program, and ELAM runs it on a **simulated NUCLEO-C031C6** – with traffic lights, motors, sensors and trains, without any real hardware. This manual is a reference book.

| Chapter | What you find there |
|---|---|
| **2** | Installation and setup: set up PlatformIO and ELAM, build the first project |
| **3** | The areas of ELAM, each explained with an example scenario |
| **4** | All 21 scenarios with setup, inputs and outputs, tasks, hints and explanations of the sample solution |
| **5** | Circuits: connect your own circuits with parts on the NUCLEO and simulate them |
| **App.** | Template, starter sketches, pin overview, commands, technical terms, the source code of the sample solutions and all parts for circuits with example programs |

### Symbols in this manual

In the pictures, **orange arrows with numbers** point to important places. They are explained below each picture, next to the same number.

- Typewriter font means: program code, commands or file names.
- ★ marks extra tasks for everyone who wants more.
- **HIGH** (1) means 3.3 V, **LOW** (0) means 0 V.
- Input and output are always meant **from the microcontroller’s point of view**.

### In which order?

Start with **Blinkly** and **Traffic light**. After that, the line “What you should know first” at the beginning of each scenario helps you.

Table: Overview of all scenarios

| No. | Scenario | Group | Difficulty |
|---|---|---|---|
| **4.1** | Blinkly | GPIOs | ●○○○○ |
| **4.2** | Traffic light | GPIOs | ●○○○○ |
| **4.3** | Traffic light with induction loop | GPIOs | ●●○○○ |
| **4.4** | Traffic light with induction loop and 7-segment display | GPIOs | ●●○○○ |
| **4.5** | Visitor counter with push button | GPIOs | ●●○○○ |
| **4.6** | Stepper motor with H-bridge | GPIOs | ●●○○○ |
| **4.7** | Code lock with matrix keypad | GPIOs | ●●●○○ |
| **4.8** | Level crossing with train | Timer | ●●●○○ |
| **4.9** | Speed measurement with capture/compare | Timer | ●●●○○ |
| **4.10** | Bottle conveyor with counter | Timer | ●●●●○ |
| **4.11** | Awning with wind sensor | Timer | ●●●●○ |
| **4.12** | Servo motor | PWM | ●●○○○ |
| **4.13** | Barrier with servo | PWM | ●○○○○ |
| **4.14** | Bottle conveyor | PWM | ●●○○○ |
| **4.15** | Water tank with level sensor | ADC | ●●○○○ |
| **4.16** | Twilight switch | ADC | ●●○○○ |
| **4.17** | Cinema with dimmable light | DAC | ●●○○○ |
| **4.18** | Access with RFID card | UART | ●●●○○ |
| **4.19** | Weather station with MQTT | MQTT | ●●●●● |
| **4.20** | Indicator lights with shift register | SPI | ●●●○○ |
| **4.21** | Traffic light via I2C port expander | I2C | ●●●○○ |

::: tipp About the sample solutions

Every scenario ends with the section **“Sample solution”** with explanations and typical mistakes. You find the complete source code in **Appendix D**.

Try it yourself first! In ELAM, you can choose the **sample solution** in the menu **My program ▾**. You then see how the finished system behaves, but not the source code.

:::

**Trademarks:** STM32, STM32duino and NUCLEO are trademarks or projects of STMicroelectronics; Arm and Cortex are trademarks of Arm Limited. ELAM is not a product of STMicroelectronics and is not connected with ST in any way. The board is a simplified drawing without manufacturer logos.
