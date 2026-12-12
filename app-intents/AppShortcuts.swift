import AppIntents

/// GymHub's Siri phrases. Siri then asks "What did you do?" and passes the answer to the coach.
/// Every phrase must include \(.applicationName); at most 10 App Shortcuts per app.
struct AppShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: LogToCoachIntent(),
      phrases: [
        "Log a set in \(.applicationName)",
        "Log my workout in \(.applicationName)",
        "Log food in \(.applicationName)",
        "Tell \(.applicationName) what I did",
        "Update \(.applicationName)"
      ],
      shortTitle: "Log to GymHub",
      systemImageName: "dumbbell.fill"
    )
  }
}
