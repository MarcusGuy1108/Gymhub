import AppIntents
internal import ExpoAppIntents

/// "Log a set in GymHub" → Siri asks what you did → GymHub opens and the coach logs it,
/// exactly as if you'd typed it into the chat.
struct LogToCoachIntent: AppIntent {
  static let title: LocalizedStringResource = "Log to GymHub"
  static let description = IntentDescription("Tell the GymHub coach what you did: a set, cardio, food or a weigh-in.")
  static let openAppWhenRun: Bool = true

  @Parameter(title: "What did you do?", requestValueDialog: "What did you do?")
  var text: String

  @MainActor
  func perform() async throws -> some IntentResult & ProvidesDialog {
    await AppIntentDispatcher.shared.dispatch(name: "logToCoach", params: ["text": .string(text)])
    return .result(dialog: "Logging it in GymHub.")
  }
}
