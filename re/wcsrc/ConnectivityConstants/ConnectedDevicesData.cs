using System.Runtime.InteropServices;

namespace ConnectivityConstants;

[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct ConnectedDevicesData
{
	public int power;

	public int cadence;

	public float speed;

	public int heartRate;

	public int secondaryPower;

	public int secondaryCadence;

	public int strokeLength;

	public float strokeTime;

	public StrokeStateEnum strokeState;

	public RowingStateEnum rowingState;

	public void Initialize()
	{
		power = 0;
		cadence = 0;
		speed = 0f;
		heartRate = 0;
		secondaryPower = 0;
		secondaryCadence = 0;
		strokeLength = 0;
		strokeTime = 0f;
		strokeState = StrokeStateEnum.INACTIVE;
		rowingState = RowingStateEnum.INACTIVE;
	}
}
