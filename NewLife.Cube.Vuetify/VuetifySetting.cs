using System.ComponentModel;
using NewLife.Configuration;
using XCode.Configuration;

namespace NewLife.Cube;

/// <summary>Vuetify skin settings</summary>
/// <remarks>Source text is English; translations live in Locales/*.yml and are resolved per request language.</remarks>
[DisplayName("Vuetify skin settings")]
[Description("Vuetify skin specific settings, stored in the parameter dictionary")]
[Config("Vuetify")]
public class VuetifySetting : Config<VuetifySetting>
{
    /// <summary>Point to the parameter dictionary table</summary>
    static VuetifySetting() => Provider = new DbConfigProvider { UserId = 0, Category = "Vuetify" };

    /// <summary>Default theme. light - light mode; dark - dark mode; system - follow the browser preference</summary>
    [Description("Default theme. light - light mode; dark - dark mode; system - follow the browser preference")]
    [Category("Appearance")]
    public String DefaultTheme { get; set; } = "system";
}
