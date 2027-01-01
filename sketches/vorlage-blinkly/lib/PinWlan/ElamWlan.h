#pragma once
// Alter Name der Bibliothek (bis 1.1.0, mit ELAM bis 0.36.1): Programme mit ElamWlan laufen damit ohne Änderung weiter.
// Für neue Programme: #include <PinWlan.h> und PinWlan statt ElamWlan.
#include "PinWlan.h"
class ElamWlan : public PinWlan {
 public:
  using PinWlan::PinWlan;
};
