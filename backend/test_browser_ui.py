import json
import urllib.request
from playwright.sync_api import sync_playwright

def test_browser_workflow():
    print("\n=======================================================")
    print("STARTING PLAYWRIGHT BROWSER UI AUTOMATION TEST")
    print("=======================================================")

    # 1. Create a session via API
    req = urllib.request.Request(
        "http://localhost:8000/api/sessions",
        data=json.dumps({
            "dailyWage": 500,
            "workingHours": 8,
            "overtime": 100,
            "overtimeUnit": "hourly",
            "paymentSchedule": "Every Saturday",
            "contractorLanguage": "te",
            "workerLanguage": "hi",
        }).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST"
    )
    with urllib.request.urlopen(req) as resp:
        session_data = json.loads(resp.read().decode("utf-8"))
        session_id = session_data["session_id"]
        print(f"1. Setup Shared Agreement Session ID: {session_id}")

    with sync_playwright() as p:
        print("2. Launching headless Microsoft Edge with simulated microphone permissions...")
        browser = p.chromium.launch(
            channel="msedge",
            headless=True,
            args=[
                "--use-fake-ui-for-media-stream",
                "--use-fake-device-for-media-stream",
            ]
        )
        context = browser.new_context(permissions=["microphone"])
        page = context.new_page()

        # 3. Open Worker Interface at Step 4 (Response screen)
        worker_url = f"http://localhost:5173/?session={session_id}&workerStep=4"
        print(f"3. Navigating to: {worker_url}")
        page.goto(worker_url, wait_until="domcontentloaded")

        # Verify Response Screen heading (Got it! / समझ आ गया! / అర్థమైంది!)
        page.wait_for_selector("h2", timeout=10000)
        heading_text = page.locator("h2").text_content()
        print(f"  ✓ Worker response screen loaded with heading: '{heading_text}'")

        # 4. Click "I Have a Question" button (identified by its mic icon)
        print("4. Clicking 'I Have a Question' button in worker UI...")
        q_btn = page.locator("button:has(svg.lucide-mic)").first
        q_btn.wait_for(state="visible", timeout=5000)
        q_btn.click()

        # 5. Type Hindi question into question textarea
        hindi_q = "क्या अतिरिक्त काम के पैसे अलग मिलेंगे?"
        print(f"5. Typing question: '{hindi_q}'")
        textarea = page.locator("textarea")
        textarea.wait_for(state="visible", timeout=5000)
        textarea.fill(hindi_q)

        # 6. Click Submit Question button (identified by its send icon)
        print("6. Clicking Submit Question button...")
        submit_btn = page.locator("button:has(svg.lucide-send)").first
        submit_btn.wait_for(state="visible", timeout=5000)
        submit_btn.click()

        # 7. Verify Success Banner in Worker UI
        page.wait_for_selector("text=Response Recorded & Saved!", timeout=15000)
        print("  ✓ Worker UI displayed 'Response Recorded & Saved!'")

        # 8. Check backend API to verify contractor sees question and translation
        req_poll = urllib.request.Request(f"http://localhost:8000/api/sessions/{session_id}/responses")
        with urllib.request.urlopen(req_poll) as resp:
            poll_data = json.loads(resp.read().decode("utf-8"))
            latest = poll_data["latest_response"]
            print("7. Contractor Polling Verification:")
            print(f"   Original Question (Hindi): {latest['message']}")
            print(f"   Translated for Contractor (Telugu): {latest['translated_message']}")
            assert latest["message"] == hindi_q
            assert latest["translated_message"] is not None

        # 9. Contractor sends reply via API: "हाँ, हर अतिरिक्त घंटे के लिए 100 रुपये मिलेंगे।"
        print("8. Contractor submits reply: 'हाँ, हर अतिरिक्त घंटे के लिए 100 रुपये मिलेंगे。'")
        req_reply = urllib.request.Request(
            f"http://localhost:8000/api/sessions/{session_id}/replies",
            data=json.dumps({
                "message": "हाँ, हर अतिरिक्त घंटे के लिए 100 रुपये मिलेंगे।",
                "responseId": latest["id"]
            }).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST"
        )
        with urllib.request.urlopen(req_reply) as resp:
            reply_resp = json.loads(resp.read().decode("utf-8"))
            print(f"   Contractor reply stored. Translated: {reply_resp['contractor_reply_translated']}")
            print(f"   Generated Audio Base64 length: {len(reply_resp['contractor_reply_audio_base64'] or '')}")
            assert reply_resp["contractor_reply_audio_base64"] is not None

        # 10. Verify Worker UI automatically receives and displays contractor reply via 3.5s polling
        print("9. Waiting for live polling update on worker screen...")
        page.wait_for_selector("text=Contractor Replied", timeout=15000)
        print("  ✓ Worker UI automatically updated with 'Contractor Replied' card without manual refresh!")

        # 11. Verify Voice audio reply button is rendered
        listen_btn = page.locator('button:has-text("Listen to Contractor\'s Voice Reply")')
        listen_btn.wait_for(state="visible", timeout=5000)
        print("  ✓ 'Listen to Contractor\'s Voice Reply' button is visible and active on worker UI.")

        # 12. Verify that the browser audio element can load and play the generated audio
        playback_result = page.evaluate("""() => {
            return new Promise((resolve) => {
                const origPlay = window.Audio.prototype.play;
                window.Audio.prototype.play = function() {
                    resolve({
                        played: true,
                        src_prefix: (this.src || '').slice(0, 25),
                        src_length: (this.src || '').length
                    });
                    return Promise.resolve();
                };
                const btn = Array.from(document.querySelectorAll("button")).find(b => b.textContent.includes("Listen to Contractor"));
                if (btn) {
                    btn.click();
                } else {
                    resolve({ played: false, error: 'Button not found' });
                }
            });
        }""")
        print("10. Browser Audio Element Playback Verification:")
        print(f"    Audio.play() Triggered: {playback_result.get('played')}")
        print(f"    Audio Source Scheme: {playback_result.get('src_prefix')}")
        print(f"    Audio Base64 Payload Size: {playback_result.get('src_length')} chars")
        assert playback_result.get("played") is True
        assert "data:audio/wav;base64," in playback_result.get("src_prefix", "")
        print("  ✓ Browser audio element successfully loaded and triggered playback of generated audio!")

        browser.close()
        print("\n=======================================================")
        print("BROWSER AUTOMATION TEST PASSED COMPLETELY!")
        print("=======================================================")

if __name__ == "__main__":
    test_browser_workflow()
