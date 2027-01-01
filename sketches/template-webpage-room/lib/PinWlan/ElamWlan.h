#pragma once
// Old name of the library (up to 1.1.0, with ELAM up to 0.36.1): programs with ElamWlan keep working without any change.
// For new programs: #include <PinWlan.h> and PinWlan instead of ElamWlan.
#include "PinWlan.h"
class ElamWlan : public PinWlan {
 public:
  using PinWlan::PinWlan;
};
