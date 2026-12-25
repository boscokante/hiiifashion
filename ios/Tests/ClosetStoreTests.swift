import XCTest
@testable import HiiiFashion

@MainActor final class ClosetStoreTests: XCTestCase {
    var folder: URL!
    var clock = Date(timeIntervalSince1970: 1_800_000_000)
    override func setUp() async throws { folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString) }
    override func tearDown() async throws { try? FileManager.default.removeItem(at: folder) }

    func open() -> ClosetStore { ClosetStore(folder: folder, starter: nil, now: { self.clock }) }
    func filled() -> ClosetStore {
        let s = open()
        for (id, c) in [("tee", Category.tops), ("shirt", .tops), ("knit", .tops), ("jeans", .bottoms), ("boots", .shoes)] { s.update(Piece(id: id, name: id, category: c, photo: "")) }
        s.update(Look(id: "b", name: "B", pieces: ["shirt", "jeans"]))
        s.update(Look(id: "a", name: "A", pieces: ["tee", "jeans", "boots"]))
        return s
    }

    func testNewUserStartsEmpty() { XCTAssertTrue(open().closet.pieces.isEmpty); XCTAssertNil(open().saveError) }

    func testEverythingSurvivesReopening() {
        let s = filled(); s.setWash("tee", true); s.swap("tee", for: "shirt", in: s.look("a")!); s.wear(s.look("a")!)
        let again = open()
        XCTAssertEqual(again.closet.pieces.count, 5)
        XCTAssertTrue(again.piece("tee")!.inWash)
        XCTAssertEqual(again.wears.first?.pieces, ["shirt", "jeans", "boots"])
        XCTAssertEqual(again.wearing(again.look("a")!), ["shirt", "jeans", "boots"])
    }

    func testDirtyPieceHidesLookUntilSwapped() {
        let s = filled(); s.setWash("tee", true)
        XCTAssertEqual(s.looks(matching: LookFilter()).ready.map(\.id), ["b"])
        XCTAssertEqual(s.looks(matching: LookFilter()).waiting.map(\.id), ["a"])
        XCTAssertFalse(s.alternatives(for: "shirt", in: s.look("b")!).contains { $0.id == "tee" })
        s.swap("tee", for: "knit", in: s.look("a")!)
        XCTAssertEqual(s.looks(matching: LookFilter()).ready.count, 2)
    }

    func testSwapKeepsOriginalAndEndsTomorrow() {
        let s = filled(); s.swap("tee", for: "knit", in: s.look("a")!)
        XCTAssertEqual(s.look("a")!.pieces, ["tee", "jeans", "boots"])
        clock.addTimeInterval(86_400)
        XCTAssertEqual(s.wearing(s.look("a")!), ["tee", "jeans", "boots"])
        s.swap("shirt", for: "knit", in: s.look("b")!)
        XCTAssertTrue(s.swaps(for: s.look("a")!).isEmpty)
    }

    func testAlternativesPutProvenPairingsFirst() {
        let s = filled()
        XCTAssertEqual(s.alternatives(for: "tee", in: s.look("a")!).map(\.id), ["shirt", "knit"])
    }

    func testWornLookGoesToTheBack() {
        let s = filled(); let first = s.looks(matching: LookFilter()).ready[0]; let w = s.wear(first)
        XCTAssertEqual(s.looks(matching: LookFilter()).ready.last?.id, first.id)
        s.delete(w)
        XCTAssertEqual(s.looks(matching: LookFilter()).ready.first?.id, first.id)
    }

    func testUnreadableClosetIsNeverOverwritten() throws {
        _ = filled(); let file = folder.appending(path: "closet.json"); try Data("broken".utf8).write(to: file)
        let s = open(); XCTAssertNotNil(s.saveError)
        s.update(Piece(name: "x", category: .tops, photo: ""))
        XCTAssertEqual(try String(contentsOf: file, encoding: .utf8), "broken")
    }

    func testStarterClosetIsComplete() throws {
        guard let starter = Bundle.main.url(forResource: "Starter", withExtension: nil) else { throw XCTSkip("Built without a starter closet") }
        let s = ClosetStore(folder: folder, starter: starter)
        XCTAssertNil(s.saveError)
        for p in s.closet.pieces { XCTAssertTrue(FileManager.default.fileExists(atPath: s.photoURL(p.photo).path), p.id) }
        for l in s.closet.looks { for id in l.pieces { XCTAssertNotNil(s.piece(id), id) }; for f in l.photos { XCTAssertNotNil(UIImage(contentsOfFile: s.photoURL(f).path), f) } }
    }
}
