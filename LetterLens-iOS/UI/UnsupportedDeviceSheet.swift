//
//  UnsupportedDeviceSheet.swift
//  LetterLens-iOS
//
//  Screen 07 and state 17. Present with `.sheet` and detents. The system draws the
//  glass sheet and the grabber; this view does not paint a sheet background.
//  Buttons come only from `prompt.actions`, so state 17 has no cloud button.
//  TODO: State 17 copy is still the placeholder. No replacement spec was in the repo.
//
//  A drag-down is a decline only when no button was pressed. `SheetChoiceRecord`
//  keeps that decision. Allow, then dismiss, stays allowed. This view does not send anything.

import SwiftUI

struct UnsupportedDeviceSheet: View {
    var prompt: UnsupportedDevicePrompt
    /// The iPhone can read on its own, but its model refused this letter.
    var afterRefusal = false
    var onReadInCloud: () -> Void = {}
    var onNotNow: () -> Void = {}
    var onKeepPrivate: () -> Void = {}
    var onOpenPrivacySettings: () -> Void = {}

    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.accessibilityReduceTransparency) private var reduceTransparency
    @Namespace private var actionGlass
    /// Drives the tick bounce only. The sheet's own presentation is its entrance,
    /// so nothing here starts invisible: gating opacity on this as well made the
    /// sheet slide up empty and fill in afterwards.
    @State private var bounce = false
    @State private var didAppear = false
    @State private var detent: PresentationDetent = .large
    @State private var choice = SheetChoiceRecord()
    @State private var cloudTaps = 0
    @State private var notNowTaps = 0
    @State private var keepTaps = 0
    @State private var settingsTaps = 0
    @ScaledMetric(relativeTo: .title2) private var heroSide: CGFloat = 52
    @ScaledMetric(relativeTo: .title2) private var heroSymbol: CGFloat = 26
    @ScaledMetric(relativeTo: .subheadline) private var checkSize: CGFloat = 16

    init(
        prompt: UnsupportedDevicePrompt,
        afterRefusal: Bool = false,
        onReadInCloud: @escaping () -> Void = {},
        onNotNow: @escaping () -> Void = {},
        onKeepPrivate: @escaping () -> Void = {},
        onOpenPrivacySettings: @escaping () -> Void = {}
    ) {
        self.prompt = prompt
        self.afterRefusal = afterRefusal
        self.onReadInCloud = onReadInCloud
        self.onNotNow = onNotNow
        self.onKeepPrivate = onKeepPrivate
        self.onOpenPrivacySettings = onOpenPrivacySettings
        _detent = State(initialValue: prompt == .keepPrivate ? .medium : .large)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: LLSpace.blockLoose) {
                hero
                titleBlock
                if prompt == .cloudFallback {
                    protections
                }
                if prompt == .keepPrivate {
                    keepPrivatePanel
                }
                actions
            }
            .padding(.horizontal, LLSpace.screen)
            .padding(.top, LLSpace.s)
            .padding(.bottom, LLSpace.l)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .scrollBounceBehavior(.basedOnSize)
        .presentationDetents([.medium, .large], selection: $detent)
        .presentationDragIndicator(.visible)
        .presentationContentInteraction(.scrolls)
        .sensoryFeedback(.impact, trigger: cloudTaps)
        .sensoryFeedback(.selection, trigger: notNowTaps)
        .sensoryFeedback(.impact, trigger: keepTaps)
        .sensoryFeedback(.selection, trigger: settingsTaps)
        .preferredColorScheme(.light)
        .onAppear {
            bounce = true
            didAppear = true
        }
    }

    private var heroForeground: Color {
        prompt.heroIsNeutral ? LLColor.ink : LLColor.cloud
    }

    private var heroTile: Color {
        prompt.heroIsNeutral ? LLColor.fillQuiet : LLColor.cloudTint
    }

    private var hero: some View {
        ClearInkIconTile(
            systemName: prompt.heroSymbolName,
            foreground: heroForeground,
            tile: heroTile,
            side: heroSide,
            symbolSize: heroSymbol,
            cornerRadius: LLRadius.tile,
            bounceTrigger: bounce
        )
    }

    private var titleBlock: some View {
        VStack(alignment: .leading, spacing: LLSpace.s) {
            Text(title)
                .font(LLFont.title)
                .tracking(-0.4)
                .foregroundStyle(LLColor.ink)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)
            Text(message)
                .font(LLFont.body)
                .foregroundStyle(LLColor.inkSecondary)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var title: LocalizedStringKey {
        if afterRefusal {
            return "This letter couldn’t be read on your iPhone"
        }
        return switch prompt {
        case .cloudFallback:
            "This iPhone can’t read letters privately"
        case .keepPrivate:
            "This iPhone can’t read letters on its own"
        }
    }

    private var message: LocalizedStringKey {
        if afterRefusal {
            switch prompt {
            case .cloudFallback:
                return "Apple’s on-device model wouldn’t read this one. We can read it in the cloud with Google’s Gemini instead."
            case .keepPrivate:
                return "Apple’s on-device model wouldn’t read this one. You’ve turned on Never upload, so we won’t send your letter anywhere."
            }
        }
        return switch prompt {
        case .cloudFallback:
            "On-device reading needs Apple Intelligence. We can read it in the cloud with Google’s Gemini instead."
        case .keepPrivate:
            "Reading on the phone needs Apple Intelligence, and this iPhone doesn’t have it. You’ve turned on Never upload, so we won’t send your letter anywhere."
        }
    }

    private var keepPrivatePanel: some View {
        VStack(alignment: .leading, spacing: LLSpace.sm) {
            Text("Nothing was read and nothing was sent.")
                .fixedSize(horizontal: false, vertical: true)
            Text("To use the cloud, turn off Never upload in Privacy. We’ll still ask before anything is sent.")
                .fixedSize(horizontal: false, vertical: true)
        }
        .clearInkBody14()
        .foregroundStyle(LLColor.ink)
        .padding(.horizontal, LLSpace.card)
        .padding(.vertical, LLSpace.block)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(LLColor.ground, in: RoundedRectangle(cornerRadius: LLRadius.button, style: .continuous))
    }

    private var protections: some View {
        VStack(alignment: .leading, spacing: LLSpace.sm) {
            protectionRow("Postcodes, phone numbers, emails and account numbers are removed first", index: 0)
            protectionRow("Only the text is sent, never the photo", index: 1)
            protectionRow("The card will say “Read in the cloud”", index: 2)
        }
        .padding(.horizontal, LLSpace.card)
        .padding(.vertical, LLSpace.block)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(LLColor.ground, in: RoundedRectangle(cornerRadius: LLRadius.button, style: .continuous))
    }

    private func protectionRow(_ text: LocalizedStringKey, index: Int) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: LLSpace.sm) {
            Image(systemName: "checkmark")
                .font(.system(size: checkSize, weight: .bold))
                .foregroundStyle(LLColor.device)
                .modifier(ClearInkCheckBounce(trigger: bounce))
                .accessibilityHidden(true)
            Text(text)
                .clearInkBody14()
                .foregroundStyle(LLColor.ink)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var actions: some View {
        Group {
            if reduceTransparency {
                actionStack
            } else {
                GlassEffectContainer(spacing: LLSpace.sm) {
                    actionStack
                }
            }
        }
        .animation(reduceMotion ? .easeOut(duration: 0.2) : .smooth, value: prompt)
    }

    private var actionStack: some View {
        VStack(spacing: LLSpace.sm) {
            ForEach(Array(prompt.actions.enumerated()), id: \.element) { index, action in
                identifiedButton(action, index: index)
            }
        }
    }

    @ViewBuilder
    private func identifiedButton(_ action: UnsupportedDeviceAction, index: Int) -> some View {
        if reduceTransparency {
            actionButton(action)
        } else {
            actionButton(action)
                .glassEffectID(index == 0 ? "unsupported-primary" : "unsupported-secondary", in: actionGlass)
        }
    }

    @ViewBuilder
    private func actionButton(_ action: UnsupportedDeviceAction) -> some View {
        switch action {
        case .readInCloud:
            ClearInkGlassButton("Read it in the cloud", kind: .prominent(LLColor.cloud)) {
                choice.record(.allowed)
                cloudTaps += 1
                onReadInCloud()
            }
        case .notNow:
            ClearInkGlassButton("Not now, keep it on my phone", kind: .regular) {
                choice.record(.declined)
                notNowTaps += 1
                onNotNow()
            }
        case .keepPrivateAndClose:
            ClearInkGlassButton("Keep it private and close", kind: .prominent(LLColor.ink)) {
                choice.record(.declined)
                keepTaps += 1
                onKeepPrivate()
            }
        case .openPrivacySettings:
            ClearInkGlassButton("Open Privacy settings", kind: .regular) {
                choice.record(.declined)
                settingsTaps += 1
                onOpenPrivacySettings()
            }
        }
    }

    /// Whether this sheet went away without a button being pressed. The caller's
    /// `onDismiss` is the one reliable place to ask: `onDisappear` also fires when
    /// SwiftUI rebuilds the sheet's content, which it does within a few
    /// milliseconds of presenting. Acting on that reported the rebuild as the
    /// reader declining, and closed the sheet on its own.
    func wasDeclinedByDismiss() -> Bool {
        choice.resolveDismiss().declinedByDismiss
    }
}

/// Checkmarks bounce once. Reduce Motion leaves the symbol still.
private struct ClearInkCheckBounce: ViewModifier {
    var trigger: Bool

    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    func body(content: Content) -> some View {
        if reduceMotion {
            content
        } else {
            content.symbolEffect(.bounce, value: trigger)
        }
    }
}

#if DEBUG

#Preview("07 Cloud fallback") {
    UnsupportedDevicePreview(prompt: .cloudFallback)
}

#Preview("07 Cloud fallback, accessibility XXL") {
    UnsupportedDevicePreview(prompt: .cloudFallback, dynamicType: .accessibility5)
}

#Preview("17 Keep it private") {
    UnsupportedDevicePreview(prompt: .keepPrivate)
}

#Preview("17 Keep it private, accessibility XXL") {
    UnsupportedDevicePreview(prompt: .keepPrivate, dynamicType: .accessibility5)
}

private struct UnsupportedDevicePreview: View {
    var prompt: UnsupportedDevicePrompt
    var dynamicType: DynamicTypeSize? = nil
    @State private var showSheet = true

    var body: some View {
        LLColor.ground
            .ignoresSafeArea()
            .sheet(isPresented: $showSheet) {
                UnsupportedDeviceSheet(prompt: prompt)
                    .dynamicTypeSize(dynamicType ?? .large)
            }
            .preferredColorScheme(.light)
    }
}

#endif
