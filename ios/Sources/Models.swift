import Foundation

enum Category: String, Codable, CaseIterable, Identifiable {
    case tops, dresses, layers, bottoms, shoes, extras
    var id: Self { self }
    var title: String { rawValue.capitalized }
    /// Head-to-toe order for looks built from pieces.
    var wearOrder: Int { [.extras: 0, .layers: 1, .tops: 2, .dresses: 3, .bottoms: 4, .shoes: 5][self]! }
}

enum Weather: String, Codable, CaseIterable, Identifiable {
    case warm, mild, cold
    var id: Self { self }
    var title: String { rawValue.capitalized }
}

enum Occasion: String, Codable, CaseIterable, Identifiable {
    case casual, dressedUp
    var id: Self { self }
    var title: String { self == .casual ? "Casual" : "Dressed up" }
}

struct Piece: Codable, Identifiable, Hashable {
    var id = UUID().uuidString
    var name: String
    var category: Category
    var photo: String
    var inWash = false
    var retired = false
    var available: Bool { !inWash && !retired }
}

struct Look: Codable, Identifiable, Hashable {
    var id = UUID().uuidString
    var name: String
    var photos: [String] = []
    var pieces: [String]
    var weather: Weather = .mild
    var occasion: Occasion = .casual
    var favorite = true
    var lovedBy: [String] = []
}

struct Wear: Codable, Identifiable, Hashable {
    enum Verdict: String, Codable { case again, change }
    var id = UUID().uuidString
    var date: Date
    var lookID: String
    var name: String
    var pieces: [String]
    var verdict: Verdict?
    var note = ""

    init(date: Date, look: Look, pieces: [String]) {
        self.date = date; lookID = look.id; name = look.name; self.pieces = pieces
    }
}

struct Closet: Codable {
    var version = 1
    var pieces: [Piece] = []
    var looks: [Look] = []
    var wears: [Wear] = []
    /// Today's swaps: look id → original piece id → replacement id. Cleared the next day.
    var swaps: [String: [String: String]]? = nil
    var swapDay: Date? = nil
}

struct LookFilter: Equatable {
    var favoritesOnly = true
    var weather: Weather?
    var occasion: Occasion?
    var isOff: Bool { !favoritesOnly && weather == nil && occasion == nil }
}
