import Foundation

/// What Ledger's app and its widgets share: the App Group, and the Today snapshot the web
/// app builds (index.html, `buildWidgetSnapshot`). The app writes it; the widget only
/// reads and draws it. No Ledger logic lives on this side.
enum LedgerShared {
    static let appGroup = "group.luxe.sgj.ledger"
    static let appScheme = "luxe.sgj.ledger"
    private static let fileName = "today-widget.json"

    /// nil when the App Group isn't available (e.g. a build signed without it)
    static var fileURL: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)?
            .appendingPathComponent(fileName)
    }

    /// Readable once the phone has been unlocked after a restart, so the widget can draw
    /// on the Home Screen and Lock Screen.
    @discardableResult
    static func write(_ data: Data) -> Bool {
        guard let url = fileURL else { return false }
        do {
            try data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            return true
        } catch {
            return false
        }
    }

    static func clear() {
        guard let url = fileURL else { return }
        try? FileManager.default.removeItem(at: url)
    }

    static func read() -> TodaySnapshot? {
        guard let url = fileURL, let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(TodaySnapshot.self, from: data)
    }

    /// The device's own date, as the web app writes it (YYYY-MM-DD, local time).
    static func localDate(_ date: Date = Date()) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
}

/// The snapshot (docs/NATIVE_MIGRATION.md §4.1). Version 2 adds Morning Prime (while it's
/// not done), today's exercise and Communications counts; version 3 the Current Focus;
/// version 4 key tasks (`Item.key`) and the whole Flow (`flow`), for the Flow widget.
/// All optional, so either side reads the other's older snapshots.
struct TodaySnapshot: Codable, Equatable {
    struct Item: Codable, Identifiable, Equatable {
        let id: String
        let title: String
        let time: String?        // "HH:MM" or nil
        let category: String?
        let done: Bool
        let open: Bool           // planned or partly done: still to do
        let link: String         // luxe.sgj.ledger://open?openAction=…
        var key: Bool? = nil     // a key task (version 4)
    }
    /// One step of today's Flow, in Flow order: an Action, planned training or a Reset Sprint.
    struct FlowItem: Codable, Equatable {
        let kind: String         // "action", "training" or "sprint"
        let id: String
        let title: String
        let time: String?        // "HH:MM" when it has a time
        let end: String?         // "HH:MM" when it also has a length
        let done: Bool
        let key: Bool?           // a key task
        let category: String?
        let link: String         // an Action opens itself; anything else opens Flow
    }
    struct Prime: Codable, Equatable {
        let label: String        // "Plan ✓ · Move 2/5"
        let short: String?       // "P ✓ M 2/5", beside the name on a row (version 3)
    }
    struct Focus: Codable, Equatable {
        let title: String        // what Shaun is focusing on now
        let context: String?     // "Action · 10:00", "Reset sprint · Inbox zero"
        let setAt: String?       // ISO 8601, when it was set
        let link: String         // opens it in Ledger
        var endsAt: String? = nil // ISO 8601, when its timer ends (a timer is optional)
    }
    struct Exercise: Codable, Equatable {
        let title: String        // "Strength", "Padel", "Rest day"
        let done: Bool
    }
    struct Comms: Codable, Equatable {
        let needs: Int           // conversations waiting on you
        let due: Int             // follow-ups due
        let waiting: Int         // waiting on someone else
    }
    let v: Int
    let date: String             // the day it describes, YYYY-MM-DD
    let dayLabel: String
    let total: Int
    let done: Int
    let items: [Item]
    let generatedAt: String?
    let prime: Prime?            // nil once it's done (or there's no Morning Prime)
    let exercise: [Exercise]?
    let comms: Comms?            // counts only, never names
    let focus: Focus?            // the Current Focus, if one is set and still live
    var flow: [FlowItem]? = nil  // today's Flow, done steps included (version 4)
    var left: Int? = nil         // Actions still to do (2026-11-09); older snapshots: total - done
    var intention: String? = nil // the day's one-line intention, for the Lock Screen (2026-12-11)

    /// What the widgets show as "4 left".
    var leftCount: Int { left ?? max(0, total - done) }
}

#if canImport(ActivityKit)
import ActivityKit

/// The focus timer as a Live Activity (app builds from 2026-10-29): the time left on the
/// Lock Screen and in the Dynamic Island, counting down with Ledger closed. The web app
/// starts, updates and ends it through LedgerWidget (`focusActivity`, `endFocusActivity`);
/// the system draws the countdown itself, so nothing needs to run while it ticks.
/// Since 2026-12-11 it also pins a focus with no timer ("a permanent pin for what the current
/// focus is"): endsAt is then nil, and the views show the focus and since when, with no
/// countdown. iOS ends any Live Activity after about eight hours; the app starts it again
/// the next time it opens.
@available(iOS 16.1, *)
struct FocusActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var title: String        // what Shaun is focusing on now
        var context: String?     // "Strength · 2 of 4", "Work · Key task"
        var startedAt: Date      // when this timer's run began, or when the focus was set
        var endsAt: Date?        // when time's up; nil for a focus with no timer
    }
}
#endif
