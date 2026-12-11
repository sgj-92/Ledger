import WidgetKit
import SwiftUI

@main
struct LedgerWidgetBundle: WidgetBundle {
    var body: some Widget {
        TodayWidget()
        FocusWidget()
        FlowWidget()
        IntentionWidget()       // the day's intention on the Lock Screen (2026-12-11)
        FocusLiveActivity()     // the focus on the Lock Screen and in the Dynamic Island
    }
}
